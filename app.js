// GANTI DENGAN URL & PUBLISHABLE KEY DARI PROJECT SUPABASE ANDA
const SUPABASE_URL = 'https://isngjlocleuylxncyohq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NWipT-QSTODyQbAPqTX7sg_hww8euMK';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let chartInstance = null;
let targetHari = parseInt(localStorage.getItem('target_hari')) || 30;
let dataTransaksiGlobal = [];

document.getElementById('input-target-hari').value = targetHari;

const loginBox = document.getElementById('login-box');
const appContent = document.getElementById('app-content');
const loginError = document.getElementById('login-error');

// Cek Status Login Saat Halaman Dibuka
async function cekSession() {
    const { data: { session } } = await db.auth.getSession();
    if (session) {
        loginBox.classList.add('hidden');
        appContent.classList.remove('hidden');
        document.getElementById('user-info').textContent = `Login sebagai: ${session.user.email}`;
        muatData();
    } else {
        loginBox.classList.remove('hidden');
        appContent.classList.add('hidden');
    }
}

// Proses Login
document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnLogin = document.getElementById('btn-login');
    btnLogin.disabled = true;
    btnLogin.textContent = 'Memeriksa...';
    loginError.textContent = '';

    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const { error } = await db.auth.signInWithPassword({ email, password });

    btnLogin.disabled = false;
    btnLogin.textContent = 'Masuk';

    if (error) {
        loginError.textContent = 'Email atau password salah: ' + error.message;
    } else {
        document.getElementById('form-login').reset();
        cekSession();
    }
});

// Proses Logout
document.getElementById('btn-logout').addEventListener('click', async () => {
    await db.auth.signOut();
    cekSession();
});

// Format Rupiah
const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(angka);
};

// Sembunyikan input foto jika jenis transaksi adalah pemasukan
document.getElementById('jenis').addEventListener('change', (e) => {
    const grupFoto = document.getElementById('grup-foto');
    grupFoto.style.display = e.target.value === 'pemasukan' ? 'none' : 'block';
});

// Simpan Target Hari
document.getElementById('form-target').addEventListener('submit', (e) => {
    e.preventDefault();
    targetHari = parseInt(document.getElementById('input-target-hari').value);
    localStorage.setItem('target_hari', targetHari);
    hitungDanRender();
});

// Upload Foto ke Supabase Storage
async function uploadFotoBarang(file) {
    if (!file) return null;
    const namaFile = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
    const { error } = await db.storage
        .from('bukti-belanja')
        .upload(namaFile, file);

    if (error) {
        alert('Gagal mengunggah foto: ' + error.message);
        return null;
    }

    const { data: urlData } = db.storage
        .from('bukti-belanja')
        .getPublicUrl(namaFile);

    return urlData.publicUrl;
}

// Tambah Transaksi Baru
document.getElementById('form-transaksi').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-simpan');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    const jenis = document.getElementById('jenis').value;
    const kategori = document.getElementById('kategori').value;
    const nominal = parseFloat(document.getElementById('nominal').value);
    const keterangan = document.getElementById('keterangan').value;
    const fileInput = document.getElementById('foto-barang');
    const tanggalHariIni = new Date().toISOString().split('T')[0];

    let fotoUrl = null;
    if (jenis === 'pengeluaran' && fileInput.files.length > 0) {
        fotoUrl = await uploadFotoBarang(fileInput.files[0]);
    }

    const { error } = await db.from('transaksi').insert([{
        jenis,
        kategori,
        nominal,
        keterangan,
        foto_url: fotoUrl,
        tanggal: tanggalHariIni
    }]);

    btn.disabled = false;
    btn.textContent = 'Simpan Transaksi';

    if (error) {
        alert('Error menyimpan data: ' + error.message);
    } else {
        document.getElementById('form-transaksi').reset();
        document.getElementById('grup-foto').style.display = 'block';
        muatData();
    }
});

// Hapus Transaksi
async function hapusTransaksi(id) {
    if (!confirm('Yakin ingin menghapus catatan ini?')) return;
    await db.from('transaksi').delete().eq('id', id);
    muatData();
}

// Ambil Data dari Supabase
async function muatData() {
    const { data, error } = await db
        .from('transaksi')
        .select('*')
        .order('tanggal', { ascending: false })
        .order('id', { ascending: false });

    if (error) {
        console.error(error);
        return;
    }

    dataTransaksiGlobal = data || [];
    hitungDanRender();
}

// Logika Utama Keuangan Mahasiswa
function hitungDanRender() {
    const hariIniStr = new Date().toISOString().split('T')[0];
    const bulanIniStr = hariIniStr.slice(0, 7);

    let totalMasuk = 0;
    let totalKeluar = 0;
    let keluarHariIni = 0;
    const mapHarian = {};

    dataTransaksiGlobal.forEach(item => {
        if (item.tanggal.startsWith(bulanIniStr)) {
            if (!mapHarian[item.tanggal]) {
                mapHarian[item.tanggal] = { masuk: 0, keluar: 0 };
            }
            if (item.jenis === 'pemasukan') {
                totalMasuk += Number(item.nominal);
                mapHarian[item.tanggal].masuk += Number(item.nominal);
            } else {
                totalKeluar += Number(item.nominal);
                mapHarian[item.tanggal].keluar += Number(item.nominal);
                if (item.tanggal === hariIniStr) {
                    keluarHariIni += Number(item.nominal);
                }
            }
        }
    });

    const sisaSaldo = totalMasuk - totalKeluar;
    const batasHarian = sisaSaldo > 0 ? Math.floor(sisaSaldo / targetHari) : 0;

    const jumlahHariPengeluaran = Object.values(mapHarian).filter(d => d.keluar > 0).length || 1;
    const rataRataKeluar = totalKeluar / jumlahHariPengeluaran;
    const estimasiHari = rataRataKeluar > 0 ? Math.floor(sisaSaldo / rataRataKeluar) : targetHari;

    document.getElementById('sisa-saldo').textContent = formatRupiah(sisaSaldo);
    document.getElementById('info-dana-awal').textContent = `Total Pemasukan Bulan Ini: ${formatRupiah(totalMasuk)}`;
    document.getElementById('batas-harian').textContent = `${formatRupiah(batasHarian)} / hari`;
    document.getElementById('sisa-hari-teks').textContent = `Target bertahan: ${targetHari} hari`;
    document.getElementById('keluar-hari-ini').textContent = formatRupiah(keluarHariIni);
    document.getElementById('estimasi-hari').textContent = `${estimasiHari < 0 ? 0 : estimasiHari} Hari`;

    const alertBox = document.getElementById('alert-box');
    const statusHarian = document.getElementById('status-harian');
    const elKeluarHariIni = document.getElementById('keluar-hari-ini');

    if (keluarHariIni > batasHarian && totalMasuk > 0) {
        const selisih = keluarHariIni - batasHarian;
        alertBox.classList.remove('hidden');
        alertBox.textContent = `PERINGATAN OVERBUDGET! Pengeluaran hari ini (${formatRupiah(keluarHariIni)}) sudah melewati batas aman harian sebesar ${formatRupiah(selisih)}. Kurangi jajan besok agar uang cukup untuk ${targetHari} hari!`;
        statusHarian.textContent = 'Status: Melebihi Batas!';
        elKeluarHariIni.classList.add('bahaya');
    } else {
        alertBox.classList.add('hidden');
        statusHarian.textContent = 'Status: Masih Aman';
        elKeluarHariIni.classList.remove('bahaya');
    }

    generateTipsHemat(batasHarian, sisaSaldo, targetHari);
    renderTabel(dataTransaksiGlobal);
    renderGrafik(mapHarian);
}

function generateTipsHemat(batasHarian, sisaSaldo, hari) {
    const elTips = document.getElementById('tips-hemat-teks');
    if (sisaSaldo <= 0) {
        elTips.innerHTML = 'Saldo kosong atau minus. Segera catat pemasukan dana bulananmu terlebih dahulu.';
        return;
    }

    if (batasHarian < 20000) {
        elTips.innerHTML = `<strong>Mode Bertahan Hidup (${formatRupiah(batasHarian)}/hari):</strong> Masak nasi sendiri di kos, beli lauk warteg/sayur matang saja, bawa botol minum air isi ulang ke kampus, dan tunda seluruh pembelian non-primer selama ${hari} hari ke depan.`;
    } else if (batasHarian <= 45000) {
        elTips.innerHTML = `<strong>Mode Hemat Standar (${formatRupiah(batasHarian)}/hari):</strong> Terapkan aturan 2x makan berat maksimal Rp 15.000/porsi, sisakan Rp 10.000 untuk kuota/print tugas, dan batasi kopi/nongkrong maksimal 1x seminggu.`;
    } else {
        elTips.innerHTML = `<strong>Mode Nyaman (${formatRupiah(batasHarian)}/hari):</strong> Budget harianmu cukup leluasa! Sisihkan minimal 20% (${formatRupiah(sisaSaldo * 0.2)}) ke tabungan darurat kos sebelum terpakai untuk belanja impulsif.`;
    }
}

function renderTabel(data) {
    const tbody = document.getElementById('tabel-transaksi');
    tbody.innerHTML = '';

    data.forEach(item => {
        const tr = document.createElement('tr');
        const badgeClass = item.jenis === 'pemasukan' ? 'badge-masuk' : 'badge-keluar';
        const fotoHtml = item.foto_url
            ? `<img src="${item.foto_url}" class="thumb-foto" onclick="bukaModal('${item.foto_url}')" title="Klik untuk perbesar">`
            : '-';

        tr.innerHTML = `
            <td>${item.tanggal}</td>
            <td><span class="${badgeClass}">${item.jenis.toUpperCase()}</span></td>
            <td>${item.kategori}</td>
            <td>${item.keterangan}</td>
            <td><strong>${formatRupiah(item.nominal)}</strong></td>
            <td>${fotoHtml}</td>
            <td><button class="btn-danger" onclick="hapusTransaksi(${item.id})">Hapus</button></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderGrafik(mapHarian) {
    const labels = Object.keys(mapHarian).sort();
    const dataMasuk = labels.map(tgl => mapHarian[tgl].masuk);
    const dataKeluar = labels.map(tgl => mapHarian[tgl].keluar);

    const ctx = document.getElementById('grafikKeuangan').getContext('2d');
    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Pemasukan (Rp)',
                    data: dataMasuk,
                    backgroundColor: '#16a34a'
                },
                {
                    label: 'Pengeluaran (Rp)',
                    data: dataKeluar,
                    backgroundColor: '#dc2626'
                }
            ]
        },
        options: {
            responsive: true,
            scales: {
                y: { beginAtZero: true }
            }
        }
    });
}

function bukaModal(url) {
    document.getElementById('img-preview').src = url;
    document.getElementById('modal-foto').classList.remove('hidden');
}

function tutupModal() {
    document.getElementById('modal-foto').classList.add('hidden');
}

document.getElementById('btn-export').addEventListener('click', () => {
    let csv = 'Tanggal,Jenis,Kategori,Keterangan,Nominal,Link Foto\n';
    dataTransaksiGlobal.forEach(row => {
        csv += `${row.tanggal},${row.jenis},"${row.kategori}","${row.keterangan}",${row.nominal},${row.foto_url || ''}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan_Keuangan_Kos_${new Date().toISOString().slice(0,7)}.csv`;
    a.click();
});

// Mulai pengecekan sesi login
cekSession();