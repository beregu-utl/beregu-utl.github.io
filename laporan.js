/* Beregu · Fitur Laporan v5 (GHK, Tool Box, Sharing; sepuluh gaya slide; logo kantor terpasang otomatis)
   Dimuat lazy saat user membuka "Laporan" dari menu "+".
   Foto, draf, dan logo pilihan sendiri hanya disimpan lokal di HP (IndexedDB) terisolasi per pemilik akun, tidak pernah dikirim ke server.
   Logo kantor diambil dari server (RPC logo_laporan, v85) sesudah login, lalu disimpan di HP. Gambarnya tidak ada di berkas ini.
   Pustaka PDF (web/lib/jspdf.umd.min.js) & PPTX (web/lib/pptxgen.bundle.js) dimuat lazy saat membuat laporan. */
(function(){
'use strict';

const SW=1280,SH=720,DPI=96;
const IDB_NAME='beregu-laporan-v1',IDB_VER=1;
const BLN_ID=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const HARI_ID=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
/* Batas isian dipilih supaya teks terpanjang pun masih terbaca di slide */
const BATAS={area:80,shift:24,bagian:50,ket:260,ketBaris:8,pekerjaan:80,judul:90,lokasi:60,pt:60,penyampai:50,pemimpin:40,izin:40,jumlah:4,bahaya:30,cegah:45,poin:60};
const MAKS={bahaya:3,poin:4};

const JENIS={
  ghk:{kode:'GHK',singkat:'GHK',nama:'Good House Keeping',berkas:'Laporan_GHK',sub:'Sebelum, proses, sesudah, absensi.',satuan:'peserta',kotak:['cov','seb','pro','ses','dok'],isian:['jumlah','mulai','selesai','lokasi']},
  tbm:{kode:'TBM',singkat:'Tool Box',nama:'Tool Box Meeting',berkas:'Tool_Box_Meeting',sub:'Pekerja, waktu, APD, bahaya, absensi.',satuan:'pekerja',kotak:['cov','keg','dok'],isian:['pekerjaan','lokasi','pt','jumlah','mulai','selesai','pemimpin','izin']},
  sk:{kode:'SK',singkat:'Sharing',nama:'Sharing Knowledge',berkas:'Sharing_Knowledge',sub:'Penyampai, poin penting, foto, absensi.',satuan:'peserta',kotak:['cov','keg','dok'],isian:['judul','penyampai','lokasi','mulai','selesai','jumlah']}
};
const jenisDari=id=>JENIS[id]?id:'ghk';
const IKON_JENIS={ghk:'gedung',tbm:'helm',sk:'mik'};
/* [kunci = nama ikon, tulisan di form dan slide] */
const APD=[['helm','Helm'],['kaca','Kacamata'],['telinga','Pelindung telinga'],['masker','Masker'],['sarung','Sarung tangan'],['rompi','Rompi'],['sepatu','Sepatu'],['harness','Harness']];
const NAMA_APD=Object.fromEntries(APD);

/* Kotak foto. Kunci 'dok' dipertahankan untuk Absensi, jadi foto Dokumentasi di draf lama tetap terbaca.
   maks: batas foto. tanpaKet: hanya foto; keterangan lama yang masih tersimpan tidak ditampilkan. */
const KOTAK_DEF=[
  {key:'cov',judul:'Cover',opsional:true,tanpaKet:true,satu:true,maks:1},
  {key:'keg',judul:'Kegiatan',opsional:true,tanpaKet:true,maks:2},
  {key:'seb',judul:'Sebelum',tag:'Sebelum',maks:2,ph:'Contoh: Banyak genangan air, lumut, ceceran pelumas dan sampah.'},
  {key:'pro',judul:'Proses',tag:'Proses',maks:3,ph:'Contoh: Disapu dan dibilas air, sampah dikumpulkan ke drum.'},
  {key:'ses',judul:'Sesudah',tag:'Sesudah',maks:2,ph:'Contoh: Area bersih dari ceceran pelumas dan sampah.'},
  {key:'dok',judul:'Absensi',tag:'Absensi',opsional:true,tanpaKet:true,utuh:true,maks:2,info:'Satu lembar tampil utuh dan besar di satu slide.'}
];
const KUNCI_KOTAK=KOTAK_DEF.map(d=>d.key);
const defKotak=key=>KOTAK_DEF.find(d=>d.key===key);
const kotakJenis=jenis=>JENIS[jenisDari(jenis)].kotak.map((k,i)=>{
  const d={...defKotak(k),no:i+1},rapat=jenis!=='ghk';
  if(k==='cov')d.info=`1 foto untuk sampul. Kalau kosong, dipakai foto ${rapat?'Kegiatan':'Sesudah'} pertama.`;
  if(k==='dok'&&rapat)d.opsional=false;
  return d;
});

/* Draf dari versi lama belum punya isian baru */
function lengkapi(r){
  r.jenis=jenisDari(r.jenis);
  r.kotak=r.kotak||{};KUNCI_KOTAK.forEach(k=>{if(!r.kotak[k])r.kotak[k]={ket:'',foto:[]}});
  ['pekerjaan','judul','lokasi','pt','penyampai','pemimpin','izin','jumlah','mulai','selesai'].forEach(k=>{if(typeof r[k]!=='string')r[k]=''});
  if(!Array.isArray(r.apd))r.apd=[];
  if(!Array.isArray(r.bahaya)||!r.bahaya.length)r.bahaya=[{a:'',b:''}];
  if(!Array.isArray(r.poin)||!r.poin.length)r.poin=['',''];
  return r;
}
/* Isian di luar isian GHK lama, hanya yang terisi dan dipakai jenis ini */
function isiTambahan(d){
  const out={};
  JENIS[jenisDari(d.jenis)].isian.forEach(k=>{const v=rapi(d[k]);if(v)out[k]=v});
  if(d.jenis==='tbm'){const a=isiApd(d),b=isiBahaya(d);if(a.length)out.apd=a;if(b.length)out.bahaya=b}
  if(d.jenis==='sk'){const p=isiPoin(d);if(p.length)out.poin=p}
  return out;
}
/* Yang wajib ada sebelum laporan bisa dibuat */
function isianKurang(d){
  const k=[],perlu=(v,nama)=>{if(!v)k.push(nama)},waktu=!!lamaWaktu(d.mulai,d.selesai);
  if(d.jenis==='tbm'){perlu(rapi(d.pekerjaan),'pekerjaan');perlu(rapi(d.lokasi),'lokasi');perlu(rapi(d.pt),'PT pelaksana');perlu(parseInt(d.jumlah,10)>0,'total pekerja');perlu(waktu,'waktu');perlu(d.kotak.dok.foto.length,'foto absensi')}
  else if(d.jenis==='sk'){perlu(rapi(d.judul),'judul');perlu(rapi(d.penyampai),'penyampai');perlu(rapi(d.lokasi),'tempat');perlu(waktu,'waktu');perlu(d.kotak.dok.foto.length,'foto absensi')}
  else perlu(d.kotak.ses.foto.length,'foto Sesudah');
  return k;
}

/* Tiga logo: bawaannya logo kantor, boleh diganti sendiri per tempat. 'kanan' memakai kunci simpanan lama, jadi logo yang sudah ada tetap terbaca. */
const LOGO_DEF=[
  {slot:'kiri',nama:'Logo kiri',ket:'Pojok kiri atas slide.'},
  {slot:'kanan',nama:'Logo kanan',ket:'Pojok kanan atas slide.'},
  {slot:'bagian',nama:'Logo bagian',ket:'Hanya di slide Terima kasih, di latar gelap.',gelap:true}
];
/* 'gelap' = logo kanan versi latar gelap untuk slide Terima kasih, hanya dari logo kantor. Tidak ada: logo kanan memakai alas putih. */
const SLOT_LOGO=[...LOGO_DEF.map(l=>l.slot),'gelap'];

/* Huruf slide: tersedia di Windows, Mac, dan iPhone. Android memakai huruf pengganti bawaannya. */
const HURUF_SANS='Arial,"Liberation Sans",Roboto,sans-serif';
const HURUF_SERIF='Georgia,"Noto Serif","Times New Roman",serif';

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const todayIso=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};

/* Bersihkan karakter kontrol ilegal XML 1.0 (termasuk U+000B, U+000C, NUL, unpaired surrogate) agar PPTX selalu valid */
function bersihTeks(s,izinkanBarisBaru=false){
  let str=String(s==null?'':s);
  str=str.replace(/\r\n/g,'\n').replace(/[\r\u000B\u000C\u2028\u2029]/g,izinkanBarisBaru?'\n':' ');
  str=str.replace(/\t/g,' ');
  if(!izinkanBarisBaru)str=str.replace(/\n/g,' ');
  /* Buang karakter kontrol XML 1.0 ilegal (0x00-0x08, 0x0B, 0x0C, 0x0E-0x1F, 0x7F, 0xFFFE, 0xFFFF) */
  str=str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/g,'');
  /* Buang unpaired UTF-16 surrogates tanpa lookbehind (aman di iOS Safari lama) */
  let out='';
  for(let i=0;i<str.length;i++){
    const c=str.charCodeAt(i);
    if(c>=0xD800&&c<=0xDBFF){
      const next=i+1<str.length?str.charCodeAt(i+1):0;
      if(next>=0xDC00&&next<=0xDFFF){out+=str[i]+str[i+1];i++}
    }else if(c>=0xDC00&&c<=0xDFFF){
      continue;
    }else{
      out+=str[i];
    }
  }
  return out;
}

function parseIso(iso){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');
  if(!m)return new Date();
  return new Date(+m[1],+m[2]-1,+m[3]);
}
function fmtTglPanjang(iso){const d=parseIso(iso);return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BLN_ID[d.getMonth()]} ${d.getFullYear()}`}
const BLN_PANJANG=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function fmtTglSlide(iso){const d=parseIso(iso);return `${d.getDate()} ${BLN_PANJANG[d.getMonth()]} ${d.getFullYear()}`}
function fmtTglPendek(iso){const d=parseIso(iso);return `${d.getDate()} ${BLN_ID[d.getMonth()]} ${d.getFullYear()}`}
function fmtTglFile(iso){const d=parseIso(iso);return `${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}.${d.getFullYear()}`}
function fmtUkuran(b){if(!b)return '0 KB';if(b<1024*1024)return `${Math.max(1,Math.round(b/1024))} KB`;return `${(b/(1024*1024)).toFixed(1).replace('.',',')} MB`}
function cleanFilePart(s,fallback){const x=bersihTeks(s,false).trim().replace(/[^a-zA-Z0-9]+/g,'').toUpperCase();return x||fallback}
const judulDraf=d=>rapi(d.jenis==='tbm'?d.pekerjaan:d.jenis==='sk'?d.judul:d.area);
const namaLaporan=d=>`${JENIS[d.jenis].singkat} ${judulDraf(d)}`.trim();
function namaBerkas(draf,ext){
  if(draf.jenis!=='ghk')return `${fmtTglFile(draf.tanggal)}_${JENIS[draf.jenis].berkas}_${cleanFilePart(judulDraf(draf),'LAPORAN').slice(0,40)}.${ext}`;
  return `${fmtTglFile(draf.tanggal)}_Laporan_GHK_${cleanFilePart(draf.area,'AREA')}_SHIFT_${cleanFilePart(draf.shift,'TANPA')}.${ext}`;
}
function totalFotoDraf(d){return KUNCI_KOTAK.reduce((s,k)=>s+((d&&d.kotak&&d.kotak[k]&&d.kotak[k].foto&&d.kotak[k].foto.length)||0),0)}

function drafAdaIsi(d){
  if(!d)return false;
  if(totalFotoDraf(d)>0)return true;
  if(bersihTeks(d.area,false).trim()||Object.keys(isiTambahan(d)).length)return true;
  if(KUNCI_KOTAK.some(k=>d.kotak&&d.kotak[k]&&bersihTeks(d.kotak[k].ket,true).trim()))return true;
  if(d.bagian&&bersihTeks(d.bagian,false).trim()&&bersihTeks(d.bagian,false).trim()!=='Utilities')return true;
  if(!d.shiftAuto&&bersihTeks(d.shift,false).trim()!==defaultShift())return true;
  if(d.tanggal&&d.tanggal!==todayIso())return true;
  return false;
}

function kotakKetTanpaFoto(draf){
  if(!draf||!draf.kotak)return [];
  return kotakJenis(draf.jenis).filter(def=>{
    const k=draf.kotak[def.key];
    return k&&!def.tanpaKet&&(!k.foto||!k.foto.length)&&bersihTeks(k.ket,true).trim().length>0;
  });
}

function batasiKetBaris(teks,maks=BATAS.ketBaris){
  const s=bersihTeks(teks,true);
  const lines=s.split('\n');
  if(lines.length<=maks)return {teks:s,dipotong:false,baris:lines.length};
  return {teks:lines.slice(0,maks).join('\n'),dipotong:true,baris:maks};
}

function pesanGalatSimpan(err){
  const nm=String((err&&err.name)||'');
  const ms=String((err&&err.message)||'').trim();
  if(/quota|storage|disk|full|penuh/i.test(nm+' '+ms)){
    return 'Ruang penyimpanan HP penuh. Hapus draf lama atau kurangi jumlah foto, lalu coba lagi. Isian kamu di layar masih aman.';
  }
  if(!ms)return 'Gagal menyimpan draf di HP. Isian kamu di layar masih aman.';
  return /isian kamu di layar masih aman/i.test(ms)?ms:`${ms.replace(/\.?$/,'.')} Isian kamu di layar masih aman.`;
}

let _profilShift='A';
let _pemilik='';
let _sesiAkun=0;
let _buatJobId=0;
const _busyFoto={};
const _fotoJobs=new Map();
const _sisaFotoMem=new Map();
const SISA_KEY='beregu-lap-sisa:';
const _drafPool=new Map();
const _dihapusIds=new Set();
const _simpanAktif=new Set();
/* Penanda jendela ini. Catatan yang ditulis jendela lain sesudah kita memuatnya tidak boleh ditimpa diam-diam. */
const JENDELA=Math.random().toString(36).slice(2)+Date.now().toString(36);
const dasarDraf=d=>d._dasar||d.updatedAt||0;
const lebihBaruDariLain=(rec,d)=>!!rec&&rec._penulis!==JENDELA&&(rec.updatedAt||0)!==dasarDraf(d);
let _ketBarisWarn={};
let _fotoLebih={}; /* pemberitahuan foto yang tidak ikut diambil karena sudah penuh, per kotak */

function catatFotoTerhenti(owner,jumlah){
  if(!validOwner(owner)||!jumlah||jumlah<=0)return;
  const baru=(ambilFotoTerhenti(owner,false)||0)+jumlah;
  _sisaFotoMem.set(owner,baru);
  try{if(typeof sessionStorage!=='undefined')sessionStorage.setItem(SISA_KEY+owner,String(baru))}catch(e){}
}
function ambilFotoTerhenti(owner,hapus=true){
  if(!validOwner(owner))return 0;
  let n=_sisaFotoMem.get(owner)||0;
  try{
    if(typeof sessionStorage!=='undefined'){
      const raw=sessionStorage.getItem(SISA_KEY+owner);
      if(raw){const v=parseInt(raw,10);if(v>n)n=v}
      if(hapus)sessionStorage.removeItem(SISA_KEY+owner);
    }
  }catch(e){}
  if(hapus)_sisaFotoMem.delete(owner);
  return n;
}
function catatSemuaFotoJobTerhenti(){
  if(!_fotoJobs.size)return;
  const perOwner=new Map();
  for(const job of _fotoJobs.values()){
    if(job&&validOwner(job.owner)&&job.sisa>0&&!_dihapusIds.has(job.drafId)){
      perOwner.set(job.owner,(perOwner.get(job.owner)||0)+job.sisa);
    }
  }
  _fotoJobs.clear();
  for(const [ow,tot] of perOwner.entries())catatFotoTerhenti(ow,tot);
}

function defaultShift(){return _profilShift}
function validOwner(ow){return typeof ow==='string'&&ow.length>0}
function logoKey(ow,slot){return (slot==='kanan'?'logo:':`logo-${slot}:`)+ow}
function gayaKey(ow){return 'gaya:'+ow}

/* ===== IndexedDB lokal terisolasi per pemilik (draf & logo) ===== */
let _idb=null;
function bukaDb(){
  if(_idb)return Promise.resolve(_idb);
  return new Promise((ok,fail)=>{
    if(!('indexedDB' in window))return fail(new Error('Penyimpanan lokal tidak tersedia di browser ini.'));
    const req=indexedDB.open(IDB_NAME,IDB_VER);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains('draf'))db.createObjectStore('draf',{keyPath:'id'});
      if(!db.objectStoreNames.contains('setelan'))db.createObjectStore('setelan',{keyPath:'key'});
    };
    req.onsuccess=()=>{_idb=req.result;ok(_idb)};
    req.onerror=()=>fail(req.error||new Error('Gagal membuka penyimpanan lokal.'));
  });
}

async function dbSemuaDraf(owner){
  if(!validOwner(owner))return [];
  const db=await bukaDb();
  return new Promise((ok,fail)=>{
    const tx=db.transaction('draf','readonly');
    const req=tx.objectStore('draf').getAll();
    req.onsuccess=()=>{
      /* Isolasi ketat: hanya draf dengan owner persis sama; draf lama tanpa owner tidak tampil ke siapa pun */
      const milik=(req.result||[]).filter(r=>r&&typeof r.owner==='string'&&r.owner===owner);
      milik.forEach(lengkapi);
      ok(milik.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)));
    };
    req.onerror=()=>fail(req.error);
  });
}

/* ===== Draf atau Sudah jadi =====
   Berkas PDF/PPTX tidak disimpan (2-5 MB per laporan). Yang disimpan hanya sidik isi dan logo saat laporan jadi;
   hasil dibuat ulang dari foto yang memang sudah ada di draf. Isi berubah = sidik beda = kembali Draf. */
function sidikDraf(d){
  const teks=(v,baris)=>bersihTeks(v,baris).trim(),tambahan=isiTambahan(d);
  return JSON.stringify([d.jenis,teks(d.area),d.tanggal,teks(d.shift),teks(d.bagian),d.gayaSesudah,gayaDari(d.tema).id,
    kotakJenis(d.jenis).map(({key,tanpaKet})=>[tanpaKet?'':teks(d.kotak[key].ket,true),d.kotak[key].foto.map(f=>[f.id,!!f.utama,!!f.utuh])]),
    ...(Object.keys(tambahan).length?[tambahan]:[])]); /* kosong: sidik GHK lama tidak berubah */
}
const sudahJadi=d=>!!(d&&d.jadi&&d.jadi.sidik===sidikDraf(d));

async function dbSimpanDraf(d,owner){
  const ow=owner||d.owner;
  if(!validOwner(ow))throw new Error('Akun belum aktif, draf tidak disimpan.');
  if(d.owner&&d.owner!==ow)throw new Error('Tidak boleh menyimpan draf milik akun lain.');
  if(d._dihapus||_dihapusIds.has(d.id))return null;
  if(d.jadi&&!sudahJadi(d))d.jadi=null; /* sudah diubah: tetap Draf sampai dibuat ulang */
  const seq=(d._saveSeq=(d._saveSeq||0)+1);
  const vEdit=d._versiEdit||0;
  const db=await bukaDb();
  if(d._dihapus||_dihapusIds.has(d.id))return null;
  const salin={...d,owner:ow,_tersimpan:true,_simpanGagal:false,_penulis:JENDELA,updatedAt:Date.now(),fotoCount:totalFotoDraf(d)};
  delete salin._dasar;delete salin._bentrok;delete salin._kotor;delete salin._versiEdit;delete salin._saveSeq;delete salin._dihapus;delete salin._errSimpan;
  return new Promise((ok,fail)=>{
    const tx=db.transaction('draf','readwrite');
    const os=tx.objectStore('draf'),cek=os.get(d.id);
    let galat=null;
    cek.onsuccess=()=>{
      try{
        /* v78 F: laporan yang sudah pernah tersimpan tapi kini tidak ada = dihapus di jendela lain; jangan dihidupkan lagi */
        if(!cek.result&&d._tersimpan){
          galat=new Error('Laporan ini sudah dihapus di jendela lain, jadi tidak disimpan lagi. Simpan sebagai salinan bila isinya masih perlu.');
          galat.bentrok=true;
          tx.abort();
        }else if(lebihBaruDariLain(cek.result,d)){
          galat=new Error('Laporan ini sudah diubah di jendela lain, jadi perubahan di sini belum disimpan.');
          galat.bentrok=true;
          tx.abort();
        }else os.put(salin);
      }catch(e){galat=galat||e;try{tx.abort()}catch(x){}}
    };
    tx.oncomplete=()=>{
      d._dasar=Math.max(d._dasar||0,salin.updatedAt);
      d._bentrok=false;
      if(!d._dihapus&&!_dihapusIds.has(d.id)&&seq===d._saveSeq){
        d._tersimpan=true;d._simpanGagal=false;d._errSimpan='';
        d.updatedAt=salin.updatedAt;
        d._kotor=(d._versiEdit||0)!==vEdit;
      }
      ok(salin);
    };
    tx.onabort=()=>{
      if(seq===d._saveSeq||(galat&&galat.bentrok))d._simpanGagal=true;
      if(galat&&galat.bentrok)d._bentrok=true;
      fail(galat||tx.error||new Error('Penyimpanan draf dibatalkan (ruang HP mungkin penuh).'));
    };
  });
}

async function dbHapusDraf(id,owner){
  if(!validOwner(owner))throw new Error('Akun tidak valid.');
  const db=await bukaDb();
  return new Promise((ok,fail)=>{
    const tx=db.transaction('draf','readwrite');
    const os=tx.objectStore('draf');
    const g=os.get(id);
    g.onsuccess=()=>{
      const rec=g.result;
      if(!rec||rec.owner!==owner)return; /* hanya pemilik yang bisa menghapus */
      os.delete(id);
    };
    tx.oncomplete=()=>ok();
    tx.onerror=()=>fail(tx.error);
  });
}

async function dbAmbilSetelan(owner,kunci){
  if(!validOwner(owner))return null;
  const db=await bukaDb();
  return new Promise((ok,fail)=>{
    const tx=db.transaction('setelan','readonly');
    const req=tx.objectStore('setelan').get(kunci);
    req.onsuccess=()=>{
      const r=req.result||null;
      ok(r&&r.owner===owner?r:null);
    };
    req.onerror=()=>fail(req.error);
  });
}

async function dbSimpanSetelan(owner,k,val){
  if(!validOwner(owner))throw new Error('Akun tidak valid.');
  const db=await bukaDb();
  return new Promise((ok,fail)=>{
    const tx=db.transaction('setelan','readwrite');
    if(val===null)tx.objectStore('setelan').delete(k);
    else tx.objectStore('setelan').put({key:k,owner,...val});
    tx.oncomplete=()=>ok();
    tx.onerror=()=>fail(tx.error||new Error('Gagal menyimpan setelan.'));
    tx.onabort=()=>fail(tx.error||new Error('Penyimpanan setelan dibatalkan (ruang HP mungkin penuh).'));
  });
}

const dbAmbilLogo=(owner,slot='kanan')=>dbAmbilSetelan(owner,logoKey(owner,slot));
const dbSimpanLogo=(owner,val,slot='kanan')=>dbSimpanSetelan(owner,logoKey(owner,slot),val);
async function dbSemuaLogo(owner){
  const isi=await Promise.all(LOGO_DEF.map(l=>dbAmbilLogo(owner,l.slot)));
  const out={};
  LOGO_DEF.forEach((l,i)=>{if(isi[i])out[l.slot]=isi[i]});
  return out;
}

/* ===== Logo kantor =====
   Diambil hanya saat Laporan dibuka. Versi yang sama tidak dikirim ulang oleh server. Server belum punya v85, tanpa sinyal,
   atau jawaban rusak: laporan tetap jalan dengan logo yang sudah ada di HP, atau tanpa logo. */
const kantorKey=ow=>'logo-kantor:'+ow;
const KANTOR_KOSONG=()=>({versi:'',isi:{},status:''}); /* status: '' | 'ambil' | 'gagal' | 'tidakada' */
const sumberLogo={
  async ambil(punya){
    const klien=typeof sb!=='undefined'?sb:null; /* klien Supabase milik index.html */
    if(!klien||!_pemilik.startsWith('user:'))return null;
    const {data,error}=await klien.rpc('logo_laporan',{p_punya:punya||null});
    if(error)throw error;
    return data;
  }
};
async function pngDariBase64(s){
  if(typeof s!=='string'||s.length>200000)throw new Error('Logo terlalu besar.');
  const u=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  if(![137,80,78,71,13,10,26,10].every((b,i)=>u[i]===b))throw new Error('Logo bukan PNG.');
  const blob=new Blob([u],{type:'image/png'});
  (await decodeUpright(blob)).tutup();
  return blob;
}
let _kantorProm=null;
function ambilLogoKantor(){
  if(_kantorProm)return _kantorProm;
  const sesi=_sesiAkun,ow=_pemilik;
  st.kantor.status='ambil';
  const kerja=(async()=>{
    let baru=null,status='';
    try{
      await null;
      let jam=0;
      const r=await Promise.race([sumberLogo.ambil(st.kantor.versi),new Promise((_,fail)=>{jam=setTimeout(()=>fail(new Error('Terlalu lama.')),20000)})]).finally(()=>clearTimeout(jam));
      if(_sesiAkun!==sesi)return;
      if(!r||typeof r!=='object')status='tidakada';
      else if(!r.sama){
        const isi={};
        for(const slot of SLOT_LOGO){
          const l=(Array.isArray(r.logo)?r.logo:[]).find(x=>x&&x.slot===slot);
          if(l)isi[slot]={blob:await pngDariBase64(l.data)};
        }
        if(_sesiAkun!==sesi)return;
        if(r.versi&&!Object.keys(isi).length)throw new Error('Jawaban tanpa gambar.'); /* jangan dicatat sebagai sudah punya */
        baru={versi:typeof r.versi==='string'?r.versi:'',isi,status:''};
        if(!Object.keys(isi).length)status='tidakada';
        await dbSimpanSetelan(ow,kantorKey(ow),baru.versi?{versi:baru.versi,isi}:null).catch(()=>{}); /* HP penuh: tetap dipakai selama Laporan terbuka */
      }
    }catch(e){status=e&&(e.code==='PGRST202'||e.code==='42883')?'tidakada':'gagal'}
    finally{
      if(_kantorProm===kerja)_kantorProm=null;
      if(_sesiAkun===sesi&&st.open){
        if(baru)st.kantor=baru;
        st.kantor.status=status;
        pasangLogo();tampilKartuLogo();
      }
    }
  })();
  _kantorProm=kerja;
  return kerja;
}

/* ===== Pemuat pustaka lokal lazy (web/lib/) ===== */
const _libProm={};
function muatSkrip(src,cek){
  if(cek())return Promise.resolve();
  if(_libProm[src])return _libProm[src];
  _libProm[src]=new Promise((ok,fail)=>{
    const s=document.createElement('script');
    s.src=src;s.async=true;
    s.onload=()=>{
      if(cek())ok();
      else{delete _libProm[src];fail(new Error(`Berkas ${src} belum tersedia (mungkin belum tersimpan saat tanpa sinyal).`))}
    };
    s.onerror=()=>{delete _libProm[src];fail(new Error(`Gagal memuat ${src}. Buka sekali saat ada sinyal.`))};
    document.head.appendChild(s);
  });
  return _libProm[src];
}
async function pastikanPustaka(){
  await Promise.all([
    muatSkrip('lib/jspdf.umd.min.js',()=>!!(window.jspdf&&window.jspdf.jsPDF)),
    muatSkrip('lib/pptxgen.bundle.js',()=>typeof window.PptxGenJS==='function')
  ]);
}

/* ===== Pemrosesan foto & logo (anti penyot, anti miring/terbalik EXIF) ===== */
async function decodeUpright(blob){
  if(typeof createImageBitmap==='function'){
    try{
      const bm=await createImageBitmap(blob,{imageOrientation:'from-image'});
      return {src:bm,w:bm.width,h:bm.height,tutup:()=>bm.close()};
    }catch(e){}
  }
  const url=URL.createObjectURL(blob);
  try{
    const img=await new Promise((ok,fail)=>{
      const i=new Image();
      i.onload=()=>ok(i);
      i.onerror=()=>fail(new Error('Format gambar tidak didukung.'));
      i.src=url;
    });
    return {src:img,w:img.naturalWidth||img.width,h:img.naturalHeight||img.height,tutup:()=>URL.revokeObjectURL(url)};
  }catch(err){
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function prosesFotoFile(file,maxSisi=1600,kualitas=0.82,sebagaiPng=false){
  if(!file)throw new Error('Berkas tidak ditemukan.');
  if(file.type&&!file.type.startsWith('image/'))throw new Error(`"${file.name}" bukan gambar.`);
  const dec=await decodeUpright(file);
  try{
    const w0=dec.w,h0=dec.h;
    if(!w0||!h0)throw new Error(`Gambar "${file.name}" rusak atau kosong.`);
    const skala=Math.min(1,maxSisi/Math.max(w0,h0));
    const w=Math.max(1,Math.round(w0*skala));
    const h=Math.max(1,Math.round(h0*skala));
    const cv=document.createElement('canvas');
    cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d');
    if(!sebagaiPng){ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,w,h)}
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(dec.src,0,0,w,h);
    const mime=sebagaiPng?'image/png':'image/jpeg';
    const blob=await new Promise((ok,fail)=>{
      try{cv.toBlob(b=>b?ok(b):fail(new Error('Gagal memproses gambar.')),mime,sebagaiPng?undefined:kualitas)}
      catch(e){fail(new Error(`Gambar "${file.name}" tidak bisa dipakai. Simpan dulu sebagai PNG atau JPG, lalu pilih lagi.`))}
    });
    cv.width=cv.height=0;
    return {id:uid(),blob,w,h,nama:bersihTeks(file.name||'foto.jpg',false),utama:false,utuh:false};
  }finally{
    dec.tutup();
  }
}

/* ===== Pengukur & pembungkus teks (dipakai bersama PDF & PPTX tanpa potong diam-diam) ===== */
let _mCtx=null;
function measureCtx(){
  if(_mCtx)return _mCtx;
  if(typeof document==='undefined'||!document.createElement)return null;
  const c=document.createElement('canvas');
  if(!c||!c.getContext)return null;
  c.width=1;c.height=1;
  _mCtx=c.getContext('2d');
  return _mCtx;
}
const hurufCss=(fontPx,bold,serif)=>`${bold?700:400} ${fontPx}px ${serif?HURUF_SERIF:HURUF_SANS}`;

function lebarTeks(teks,fontPx,bold,serif){
  const ctx=measureCtx();
  if(ctx){
    ctx.font=hurufCss(fontPx,bold,serif);
    return ctx.measureText(teks).width;
  }
  return teks.length*fontPx*(bold?0.6:0.54);
}

/* Bungkus teks UTUH (tidak pernah membuang kata/karakter). Memecah kata sangat panjang bila melebihi maxW. */
function bungkusUtuh(teks,maxW,fontPx,bold=false,serif=false){
  const bersih=bersihTeks(teks,true).trim();
  if(!bersih)return [];
  const paragraf=bersih.split(/\n+/);
  const hasil=[];
  for(const p of paragraf){
    const kataList=p.trim().split(/\s+/).filter(Boolean);
    if(!kataList.length)continue;
    let cur='';
    const pecahKataPanjang=kata=>{
      let tmp='';
      for(const ch of kata){
        if(tmp&&lebarTeks(tmp+ch,fontPx,bold,serif)>maxW){hasil.push(tmp);tmp=ch}
        else tmp+=ch;
      }
      return tmp;
    };
    for(const kata of kataList){
      if(!cur){
        cur=lebarTeks(kata,fontPx,bold,serif)>maxW?pecahKataPanjang(kata):kata;
      }else if(lebarTeks(cur+' '+kata,fontPx,bold,serif)<=maxW){
        cur+=' '+kata;
      }else{
        hasil.push(cur);
        cur=lebarTeks(kata,fontPx,bold,serif)>maxW?pecahKataPanjang(kata):kata;
      }
    }
    if(cur)hasil.push(cur);
  }
  return hasil;
}

/* Pilih ukuran huruf terbesar yang MUAT UTUH. Sisa lebar 8% untuk HP/WPS yang mengganti huruf.
   par = teks, atau daftar paragraf [{teks,b}]. Bila ukuran terkecil pun lebih tinggi dari maxH, teks tetap utuh dan
   pemanggil yang memberi ruang (h dikembalikan apa adanya). */
function muatTeks(par,w,sizes,maxH,o={}){
  const daftar=(Array.isArray(par)?par:[{teks:par}])
    .map(p=>({b:p.b==null?!!o.b:p.b,teks:bersihTeks(p.teks,true).trim().replace(/\s*\n\s*/g,'\n').replace(/ {2,}\|/g,'  |')}))
    .filter(p=>p.teks);
  let pilih=null;
  const terkecil=sizes[sizes.length-1];
  for(const fz of sizes){
    /* kata: kecilkan huruf dulu sebelum memenggal kata yang panjang */
    if(o.kata&&fz>terkecil&&daftar.some(p=>p.teks.split(/\s+/).some(k=>lebarTeks(k,fz,p.b,!!o.serif)>w*0.92)))continue;
    const lh=Math.round(fz*(o.r||1.3));
    const baris=[];
    daftar.forEach(p=>bungkusUtuh(p.teks,w*0.92,fz,p.b,!!o.serif).forEach(t=>baris.push({t,b:p.b})));
    pilih={par:daftar,baris,fz,lh,h:baris.length*lh};
    if(pilih.h<=maxH&&(!o.satuBaris||baris.length<=1))return pilih;
  }
  return pilih;
}

/* ===== ISI laporan: satu susunan per jenis. Tidak tahu apa pun soal warna atau letak =====
   Jenis berikutnya cukup menambah satu fungsi di SUSUNAN yang mengembalikan bentuk yang sama. */
const gabungDan=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' dan '+a[a.length-1];
const rapi=v=>bersihTeks(v,false).trim();

/* Foto dibagi menurut batas per slide; draf lama yang melebihi batas tetap masuk semua, di slide lanjutan */
function pecahFoto(list,maks=3){
  const n=list.length,k=Math.max(1,Math.ceil(n/maks)),base=Math.floor(n/k),sisa=n%k,out=[];
  let idx=0;
  for(let i=0;i<k;i++){const sz=base+(i<sisa?1:0);out.push(list.slice(idx,idx+sz));idx+=sz}
  return out;
}

/* Jam mulai dan selesai. Selesai lebih awal dari mulai berarti lewat tengah malam. */
const keMenit=v=>{const m=/^(\d{2}):(\d{2})/.exec(v||'');return m?+m[1]*60+ +m[2]:null};
function lamaWaktu(a,b){
  const m=keMenit(a),n=keMenit(b);
  if(m==null||n==null||m===n)return '';
  const t=(n-m+1440)%1440,j=Math.floor(t/60),s=t%60;
  return [j?j+' jam':'',s?s+' menit':''].filter(Boolean).join(' ');
}
const angkaWaktu=d=>{
  const lama=lamaWaktu(d.mulai,d.selesai),jam=v=>v.slice(0,5).replace(':','.');
  return {n:parseInt(d.jumlah,10)||0,satuan:JENIS[d.jenis].satuan,mulai:lama?jam(d.mulai):'',selesai:lama?jam(d.selesai):'',lama};
};
const isiBahaya=d=>(d.bahaya||[]).map(b=>({a:rapi(b&&b.a),b:rapi(b&&b.b)})).filter(b=>b.a||b.b);
const isiPoin=d=>(d.poin||[]).map(rapi).filter(Boolean);
const isiApd=d=>APD.map(a=>a[0]).filter(k=>(d.apd||[]).includes(k));

const slideLembar=(draf,hadir)=>draf.kotak.dok.foto.map((f,i,a)=>({tipe:'lembar',judul:'Absensi'+(a.length>1?` (${i+1}/${a.length})`:''),fotos:[f],hadir}));
const nomori=(slides,umum)=>slides.map((s,i)=>Object.assign(s,umum,{hal:i+1,total:slides.length}));

function susunGhk(draf){
  const area=rapi(draf.area)||'Area / Unit';
  const shift=rapi(draf.shift)||defaultShift()||'—';
  const bagian=rapi(draf.bagian)||'Utilities';
  const K=k=>draf.kotak[k]||{ket:'',foto:[]};
  const slides=[];
  const ada=[['seb','Sebelum'],['pro','Proses'],['ses','Sesudah']].filter(([k])=>K(k).foto.length);
  const ringkas=gabungDan(ada.map(x=>x[1].toLowerCase()));
  const fotoUtama=K('cov').foto[0]||K('ses').foto[0]||K('pro').foto[0]||K('seb').foto[0]||null;
  slides.push({
    tipe:'sampul',atas:'Laporan Kegiatan',judul:'Good House Keeping',
    judulSempit:['Good','House','Keeping'],judulLebar:['Good House','Keeping'],
    ringkas:ringkas.charAt(0).toUpperCase()+ringkas.slice(1),
    baris:[['pin','Unit',area],['gedung','Bagian',bagian],['orang','Shift',shift]],foto:fotoUtama
  });

  const w=angkaWaktu(draf),lokasi=rapi(draf.lokasi);
  if(w.n||w.mulai||lokasi){
    const lain=[...K('ses').foto,...K('pro').foto,...K('seb').foto].find(f=>f!==fotoUtama)||fotoUtama;
    slides.push({tipe:'info',judul:'Sekilas kegiatan',...w,rinci:lokasi?[['pin','Lokasi',lokasi]]:null,fotos:lain?[lain]:[]});
  }

  const tahap=ada.map(x=>x[1]);
  const tambahBagian=(def,daftar,ket,mulai=1,total=0)=>{
    if(!daftar.length)return;
    const chunks=pecahFoto(daftar,def.maks);
    const n=total||chunks.length;
    chunks.forEach((chunk,ci)=>slides.push({
      tipe:'isi',judul:n>1?`${def.tag} (${ci+mulai}/${n})`:def.tag,ket,fotos:chunk,tahap,aktif:tahap.indexOf(def.tag)
    }));
  };
  tambahBagian(defKotak('seb'),K('seb').foto,K('seb').ket);
  tambahBagian(defKotak('pro'),K('pro').foto,K('pro').ket);

  if(draf.gayaSesudah==='duo'&&K('seb').foto.length&&K('ses').foto.length){
    const m=defKotak('ses').maks,sisa=K('ses').foto.slice(m);
    slides.push({
      tipe:'duo',tahap,
      kiri:{judul:'Sebelum',ket:K('seb').ket,fotos:K('seb').foto.slice(0,m)},
      kanan:{judul:'Sesudah',ket:K('ses').ket,fotos:K('ses').foto.slice(0,m)}
    });
    if(sisa.length)tambahBagian(defKotak('ses'),sisa,K('ses').ket,2,pecahFoto(sisa,m).length+1);
  }else{
    tambahBagian(defKotak('ses'),K('ses').foto,K('ses').ket);
  }
  slides.push(...slideLembar(draf,w.n?w:null));
  slides.push({tipe:'tutup',judul:'Terima kasih',sub:`Good House Keeping, unit ${area}, shift ${shift}`,foto:fotoUtama});
  return nomori(slides,{jenis:'ghk',kepala:`Laporan GHK ${area}`,tanggal:fmtTglSlide(draf.tanggal),kaki:`Good House Keeping | ${bagian} | Shift ${shift}`});
}

/* Tool Box dan Sharing: sampul, satu slide infografis, absensi, terima kasih */
function susunRapat(draf,isi){
  const nama=JENIS[draf.jenis].nama,tanggal=fmtTglSlide(draf.tanggal),keg=draf.kotak.keg.foto,foto=draf.kotak.cov.foto[0]||keg[0]||null;
  const w=angkaWaktu(draf);
  const slides=[{tipe:'sampul',atas:nama,judul:isi.judul||nama,baris:isi.baris.filter(b=>b[2]),foto}];
  if(isi.info)pecahFoto(keg.length?keg:foto?[foto]:[],2).forEach((fotos,i)=>slides.push(i
    ?{tipe:'info',...w,n:0,mulai:'',fotos}
    :{tipe:'info',...w,...isi.info,fotos}));
  slides.push(...slideLembar(draf,w.n?w:null),{tipe:'tutup',judul:'Terima kasih',sub:`${nama}, ${tanggal}`,foto});
  return nomori(slides,{jenis:draf.jenis,kepala:nama,tanggal,kaki:[nama,isi.kaki].filter(Boolean).join(' | ')});
}
const adaIsi=a=>a.length?a:null;
function susunTbm(draf){
  const t=k=>rapi(draf[k]);
  return susunRapat(draf,{
    judul:t('pekerjaan'),kaki:t('lokasi'),
    baris:[['pin','Lokasi',t('lokasi')],['gedung','Pelaksana',t('pt')]],
    info:{apd:adaIsi(isiApd(draf)),bahaya:adaIsi(isiBahaya(draf)),
      rinci:adaIsi([['orang','Pemimpin toolbox',t('pemimpin')],['izin','Izin kerja',t('izin')]].filter(k=>k[2]))}
  });
}
function susunSk(draf){
  const t=k=>rapi(draf[k]),w=angkaWaktu(draf),poin=adaIsi(isiPoin(draf));
  return susunRapat(draf,{
    judul:t('judul'),kaki:t('lokasi'),
    baris:[['mik','Penyampai',t('penyampai')],['pin','Tempat',t('lokasi')],['jam','Waktu',w.mulai&&`${w.mulai} sampai ${w.selesai}`]],
    info:poin||draf.kotak.keg.foto.length?{poin}:null /* tanpa poin dan foto kegiatan: slide isi tidak dibuat */
  });
}

const SUSUNAN={ghk:susunGhk,tbm:susunTbm,sk:susunSk};
const susunSlide=draf=>SUSUNAN[jenisDari(draf.jenis)](draf);

/* Lembar absensi: tulisannya kecil, jadi satu lembar per slide, hampir setinggi slide, tidak dipotong */
const LEMBAR={x:356,y:98,w:876,h:560};

/* ===== Ikon garis, digambar sendiri pada kisi 24 ('orang' berisi penuh) ===== */
const bulat=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`;
const IKON={
  orang:bulat(12,7,4)+'M4 22v-3a8 8 0 0 1 16 0v3z',
  jam:bulat(12,12,9)+'M12 7v5l3.5 2.5',
  pin:'M12 22s7-7 7-12.5a7 7 0 0 0-14 0C5 15 12 22 12 22z'+bulat(12,9.5,2.5),
  gedung:'M4 21V5l9-2v18M13 9l7 2v10M2 21h20M7.5 8h2M7.5 12h2M7.5 16h2M16.5 14h.5M16.5 17.5h.5',
  mik:'M9 5.5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.5 11a6.500 6.500 0 0 0 13 0M12 17.5V21M8.5 21h7',
  izin:'M6 2.5h8l4.500 4.500v14.5H6zM14 2.5V7h4.500M9 13l2 2 4-4',
  helm:'M3 17a9 9 0 0 1 18 0M1.5 17h21v2.5h-21zM9.5 8.5V5h5v3.5',
  kaca:'M5 8h2.500a3 3 0 0 1 3 3v1a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-1a3 3 0 0 1 3-3zM16.5 8H19a3 3 0 0 1 3 3v1a3 3 0 0 1-3 3h-2.500a3 3 0 0 1-3-3v-1a3 3 0 0 1 3-3zM10.5 10.5q1.500-1 3 0',
  masker:'M4.500 8.500q7.500-4.500 15 0v5.500q-2 5-7.500 5.500q-5.500-.5-7.500-5.500zM4.500 10H2v3.500h2.500M19.500 10H22v3.500h-2.500M8.500 11.500h7M8.500 14.500h7',
  telinga:'M4.500 13v-1a7.500 7.500 0 0 1 15 0v1M2.500 13h4.500v7H2.500zM17 13h4.500v7H17z',
  sarung:'M7 21v-6L4 10.500a1.600 1.600 0 0 1 2.700-1.500L8 11V4.500a1.500 1.500 0 0 1 3 0V10 3.500a1.500 1.500 0 0 1 3 0V10 5a1.500 1.500 0 0 1 3 0v9l-1 3v4z',
  rompi:'M8 2.500 4 5.500V21h16V5.500l-4-3-4 6zM4 12h16M4 16h16M12 8.500V21',
  sepatu:'M5 3.500h7V12l7.500 3a3 3 0 0 1 2 3v2.500H5zM5 17.500h16.500M12 8.500h-3',
  harness:bulat(12,12,2.5)+'M6 2.500l4.300 7.600M18 2.500l-4.300 7.600M10.300 13.900L6 21.500M13.700 13.900L18 21.500M4 2.500h4M16 2.500h4M3.500 21.500h5M15.500 21.500h5',
  awas:'M12 3 22 20.500H2zM12 9.500V14.500M12 17.200v.3',
  aman:'M12 2.500 20 5.500V12c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V5.500zM8.500 11.800l2.500 2.500 4.500-5',
  kanan:'M3 12h17M13.500 5.500 20 12l-6.500 6.500'
};
function lukisIkon(ctx,nama,x,y,s,c,tebal=1.9){
  ctx.save();
  ctx.translate(x,y);ctx.scale(s/24,s/24);
  const p=new Path2D(IKON[nama]);
  if(nama==='orang'){ctx.fillStyle=c;ctx.fill(p)}
  else{ctx.strokeStyle=c;ctx.lineWidth=tebal;ctx.lineCap=ctx.lineJoin='round';ctx.stroke(p)}
  ctx.restore();
}

/* ===== Objek slide (px pada kanvas 1280x720). Satu daftar ini digambar ke PDF dan ke PPTX, jadi keduanya serupa =====
   kotak: r sudut bulat, sh bayangan, a kepekatan warna. Lingkaran = kotak yang r-nya setengah sisi. */
const oKotak=(x,y,w,h,c,o)=>({t:'kotak',x,y,w,h,c,...o});
const oBulat=(x,y,d,c,o)=>oKotak(x,y,d,d,c,{r:d/2,...o});
const oPoli=(pts,c)=>({t:'poli',pts,c});
/* d = jalur M L H V C Q Z dengan titik mutlak; garis = tebal garis tanpa isi */
const oJalur=(d,c,garis=0)=>({t:'jalur',d,c,garis});
/* Gambar kecil dari kode; jadi PNG transparan di PPTX, satu berkas per kunci */
const oGambar=(kunci,x,y,w,h,lukis)=>({t:'gambar',kunci,x,y,w,h,lukis});
const oIkon=(nama,x,y,s,c,tebal)=>oGambar(`${nama}|${Math.round(s)}|${c}|${tebal||''}`,x,y,s,s,ctx=>lukisIkon(ctx,nama,0,0,s,c,tebal));
/* Logo kanan versi latar gelap, langsung di latar tanpa alas */
const logoGelap=l=>{const u=pasLogo(l,270,84);return oLogo(l,SW-56-u.w,48,u.w,u.h)};
/* Bidang di pojok kanan atas, sudut kiri bawahnya lengkung berjari-jari r */
const alasLengkung=(x,h,r,c)=>oPoli([[x,0],[SW,0],[SW,h],...Array.from({length:17},(_,i)=>{const s=Math.PI/2*(1+i/16);return [x+r+r*Math.cos(s),h-r+r*Math.sin(s)]})],c);
/* bentuk = jalur pemotong foto (titik mutlak); r = sudut bulat kecil */
const oFoto=(foto,b,x=0,y=0,o)=>({t:'foto',foto,x:x+b.x,y:y+b.y,w:b.w,h:b.h,crop:b.crop!==false,...o});
const oLogo=(logo,x,y,w,h)=>({t:'logo',logo,x,y,w,h});
const oLatar=(x,y,w,h,png,lukis,foto=null,k=0)=>({t:'latar',x,y,w,h,png,lukis,foto,k});
/* m = hasil muatTeks; o: c warna, al rata, va letak tegak, b tebal, serif, ls jarak huruf */
const oTeks=(x,y,w,h,m,o={})=>({t:'teks',x,y,w,h,m,...o});
const teksSatu=(teks,w,sizes,o={})=>muatTeks(teks,w,sizes,1e4,{...o,satuBaris:true});
/* Teks di tengah kotaknya; s = ukuran terbesar, mengecil sampai muat tanpa memenggal kata */
const tangga=s=>{const a=[];for(let f=s;f>13;f=Math.floor(f*0.92))a.push(f);a.push(13);return a};
const oTulis=(x,y,w,h,teks,o)=>oTeks(x,y,w,h,muatTeks(teks,w,Array.isArray(o.s)?o.s:tangga(o.s),h,{b:o.b!==false,r:o.r||1.18,serif:o.serif,kata:true,satuBaris:o.satu}),{va:'middle',...o,b:undefined});
/* Judul tetap: baris sudah ditentukan, tidak dibungkus lagi */
const judulTetap=(baris,fz,lh,b=true)=>({par:baris.map(teks=>({teks,b})),baris:baris.map(t=>({t,b})),fz,lh,h:baris.length*lh});

/* Ukuran logo tanpa pernah gepeng */
function pasLogo(logo,maxW,maxH){
  const r=Math.min(maxW/logo.w,maxH/logo.h);
  return {w:logo.w*r,h:logo.h*r};
}
/* Kepala putih: logo kiri | judul + tanggal | logo kanan. Tanpa kedua logo, judul pindah ke kiri.
   o: alas pengganti, y geser turun, tepi jarak logo ke sisi slide */
function kepalaSlide(s,L,h,warna,o={}){
  const y0=o.y||0,tepi=o.tepi||40,out=o.alas?[o.alas]:[oKotak(0,0,SW,h,'#FFFFFF')];
  if(L.kiri){const u=pasLogo(L.kiri,270,h*0.64);out.push(oLogo(L.kiri,tepi,y0+(h-u.h)/2,u.w,u.h))}
  if(L.kanan){const u=pasLogo(L.kanan,270,h*0.74);out.push(oLogo(L.kanan,SW-tepi-u.w,y0+(h-u.h)/2,u.w,u.h))}
  const kosong=!L.kiri&&!L.kanan;
  const x=kosong?tepi+8:330,w=kosong?1184-2*(tepi-40):620,al=kosong?'left':'center';
  const j=muatTeks(s.kepala,w,[24,21,19,18,16,14],h-30,{b:true,r:1.16,serif:o.serif});
  const y=y0+(h-j.h-24)/2;
  out.push(oTeks(x,y,w,j.h,j,{c:warna,al,serif:o.serif}),
    oTeks(x,y+j.h,w,24,teksSatu(s.tanggal,w,[19],{r:1.26}),{c:'#5A6573',al}));
  return out;
}

/* ===== Susunan 1 sampai 3 foto: selalu utuh, bingkai mengikuti rasio foto =====
   Dicoba sebaris, bertumpuk, dan satu besar + dua bertumpuk; yang fotonya paling besar dipakai. */
function susunFoto(fotos,W,H,gap=12){
  const ar=fotos.map(f=>(f.w||4)/(f.h||3)),n=ar.length,jml=a=>a.reduce((s,v)=>s+v,0),calon=[];
  if(!n)return {w:0,h:0,luas:0,kotak:[]};
  {
    const h=Math.min(H,(W-gap*(n-1))/jml(ar));let x=0;
    calon.push(ar.map(a=>{const b={x,y:0,w:a*h,h,crop:false};x+=b.w+gap;return b}));
  }
  if(n>1){
    const w=Math.min(W,(H-gap*(n-1))/jml(ar.map(a=>1/a)));let y=0;
    calon.push(ar.map(a=>{const b={x:0,y,w,h:w/a,crop:false};y+=b.h+gap;return b}));
  }
  if(n===3)for(let i=0;i<3;i++){
    const sisa=[0,1,2].filter(k=>k!==i),p=jml(sisa.map(k=>1/ar[k]));
    const h=Math.min(H,(W-gap+gap/p)/(ar[i]+1/p)),w2=(h-gap)/p,k=[];let y=0;
    k[i]={x:0,y:0,w:ar[i]*h,h,crop:false};
    sisa.forEach(q=>{k[q]={x:ar[i]*h+gap,y,w:w2,h:w2/ar[q],crop:false};y+=w2/ar[q]+gap});
    calon.push(k);
  }
  let pilih=null;
  for(const k of calon){
    const luas=jml(k.map(b=>b.w*b.h));
    if(!pilih||luas>pilih.luas*1.02)pilih={luas,kotak:k,w:Math.max(...k.map(b=>b.x+b.w)),h:Math.max(...k.map(b=>b.y+b.h))};
  }
  return pilih;
}
/* Foto di tengah bidang; px/py 0..1 menggeser ke tepi */
const pasangFoto=(fotos,sf,x,y,w,h,o,px=0.5,py=0.5)=>sf.kotak.map((b,i)=>oFoto(fotos[i],b,x+(w-sf.w)*px,y+(h-sf.h)*py,o));
const kisiFoto=(fotos,x,y,w,h,gap)=>pasangFoto(fotos,susunFoto(fotos,w,h,gap),x,y,w,h);
function fotoLembar(fotos,b=LEMBAR,o){
  return pasangFoto(fotos,susunFoto(fotos,b.w,b.h),b.x,b.y,b.w,b.h,{asli:true,...o});
}
/* Letak foto sampul: foto tegak mendapat bingkai selebar fotonya, foto mendatar mendapat bidang w */
function arahSampul(s,h,w,min,maks){
  const ar=s.foto?s.foto.w/s.foto.h:0;
  return ar&&ar<0.86?{tegak:true,w:Math.max(min,Math.min(maks,h*ar))}:{tegak:false,w};
}

/* ===== Balok isi bersama untuk slide infografis ===== */
/* Satu ikon satu orang sampai 20; lebih dari itu satu ikon mewakili 5 orang, dan seterusnya. Angkanya selalu tepat. */
function oOrang(n,x,y,w,h,c,al='left',maks=32){
  const per=n<=20?1:n<=150?5:Math.ceil(n/300)*10,jml=Math.ceil(n/per);
  let s=0,br=1;
  for(let b=1;b<=3;b++){const t=Math.min(maks,h/(b*1.14),w/(Math.ceil(jml/b)*0.96));if(t>s*1.05){s=t;br=b}}
  if(s<9)return [];
  const kol=Math.ceil(jml/br),lw=kol*s*0.96,lh=br*s*1.14;
  return [oGambar(`orang${jml}|${br}|${Math.round(s)}|${c}`,al==='center'?x+(w-lw)/2:x,y,lw,lh,ctx=>{
    for(let i=0;i<jml;i++)lukisIkon(ctx,'orang',(i%kol)*s*0.96,Math.floor(i/kol)*s*1.14,s*0.9,c);
  })];
}
/* Angka besar + satuan + deretan orang di dalam satu kotak. o: c angka, tc satuan, ic ikon, al */
function blokAngka(s,x,y,w,h,o){
  const t=String(s.n),al=o.al||'left',lb=0.56*t.length;
  if(w>h*1.7){
    const fz=Math.min(120,h*0.78,w*0.4/lb),lw=fz*lb+20,tx=x+lw,tw=w-lw,ih=Math.min(64,h/2-8);
    return [oTulis(x,y,lw+20,h,t,{s:[fz],c:o.c,r:1,ls:-fz*0.04}),
      oTulis(tx,y+h/2-34,tw,32,s.satuan,{s:26,c:o.tc,satu:true}),...oOrang(s.n,tx,y+h/2+6,tw,ih,o.ic)];
  }
  const ih=h>150?Math.min(72,h*0.26):0,fz=Math.min(150,(h-ih-36)*0.92,w*0.92/lb),tot=fz+34+(ih?ih+10:0),y0=y+(h-tot)/2;
  return [oTulis(x,y0,w,fz,t,{s:[fz],c:o.c,al,r:1,ls:-fz*0.04}),
    oTulis(x,y0+fz,w,34,s.satuan,{s:26,c:o.tc,al,satu:true}),
    ...(ih?oOrang(s.n,x,y0+fz+44,w,ih,o.ic,al):[])];
}
/* Jam mulai ke selesai, lamanya di bawah. o: c garis, tc jam, lc lama */
function blokWaktu(s,x,y,w,h,o){
  const mati=(tx,ty,tw,th,t,q)=>oTulis(tx,ty,tw,th,t,{satu:true,...q});
  if(w>=250&&h>=92){
    const fz=Math.min(38,w/8),y0=y+(h-34-fz*1.3-30)/2;
    return [oKotak(x+10,y0+9,w-20,6,o.c),oBulat(x,y0,24,o.c),oBulat(x+w-24,y0,24,o.c),
      mati(x,y0+32,w/2,fz*1.3,s.mulai,{s:fz,c:o.tc}),mati(x+w/2,y0+32,w/2,fz*1.3,s.selesai,{s:fz,c:o.tc,al:'right'}),
      mati(x,y0+32+fz*1.3,w,28,s.lama,{s:21,b:false,c:o.lc,al:'center'})];
  }
  if(h>=150&&!o.rapat){
    const y0=y+(h-150)/2,x0=x+Math.max(0,(w-150)/2);
    return [oKotak(x0+8,y0+18,6,66,o.c),oBulat(x0,y0+8,22,o.c),oBulat(x0,y0+68,22,o.c),
      mati(x0+38,y0,w-38,38,s.mulai,{s:30,c:o.tc}),mati(x0+38,y0+60,w-38,38,s.selesai,{s:30,c:o.tc}),
      mati(x,y0+116,w,28,s.lama,{s:20,b:false,c:o.lc,al:'center'})];
  }
  const dua=w<190&&h>=116,hj=dua?76:40,y0=y+(h-hj-28)/2;
  return [oTulis(x,y0,w,hj,dua?`${s.mulai}\n${s.selesai}`:`${s.mulai} - ${s.selesai}`,{s:dua?30:32,c:o.tc,al:'center',satu:!dua}),
    mati(x,y0+hj,w,28,s.lama,{s:20,b:false,c:o.lc,al:'center'})];
}
/* Alat pelindung diri; o.alas(cx,y,d) menggambar dasarnya, c warna ikon, tc tulisan */
function blokApd(daftar,x,y,w,h,o){
  let br=1,d=0;
  for(let b=1;b<=2;b++){const t=Math.min(o.maks||84,h/b-44,w/Math.ceil(daftar.length/b)-14);if(t>d*1.12){d=t;br=b}}
  const kol=Math.ceil(daftar.length/br),lg=w/kol,hb=Math.min(h/br,d+54);
  const fz=Math.min(...daftar.map(k=>muatTeks(NAMA_APD[k],lg-2,[19,18,17,16,15,14,13],40,{b:true,r:1.12,kata:true}).fz));
  return daftar.flatMap((k,i)=>{
    const cx=x+lg*(i%kol+0.5),yy=y+(h-hb*br)/2+Math.floor(i/kol)*hb;
    return [...[].concat(o.alas(cx,yy,d)),oIkon(k,cx-d*0.29,yy+d*0.21,d*0.58,o.c),
      oTulis(cx-lg/2+1,yy+d+3,lg-2,40,NAMA_APD[k],{s:[fz],c:o.tc,al:'center',va:'top',r:1.12})];
  });
}
/* Keterangan kecil berikon: pemimpin, izin kerja, lokasi */
function blokKaki(kaki,x,y,w,h,o){
  const n=kaki.length,lg=o.tegak?w:w/n,hg=o.tegak?h/n:h;
  return kaki.flatMap(([i,l,v],k)=>{
    const X=x+(o.tegak?0:k*lg),Y=y+(o.tegak?k*hg:0),hv=Math.min(hg-22,o.besar?84:48),t=oTulis(X+46,0,lg-56,hv,v,{s:o.besar?30:22,c:o.tc,va:'top',r:1.14}),y0=Y+(hg-22-Math.min(hv,t.m.h))/2;
    return [oIkon(i,X,y0+7,34,o.ic),oTulis(X+46,y0,lg-56,22,l,{s:18,b:false,c:o.lc,satu:true}),{...t,y:y0+22}];
  });
}
/* Baris isian di sampul. o: alas(x,y) dasar ikon 50 px, ic, lc, tc, s ukuran terbesar, jarak */
function barisInfo(baris,x,y,w,maks,o){
  let m,t,n=baris.length;
  for(const fz of tangga(o.s||25)){
    m=baris.map(b=>muatTeks(b[2],w-66,[fz],1e4,{b:true,r:1.18,kata:true}));t=m.map(k=>Math.max(52,25+k.h));
    if(m.every(k=>k.baris.length<=2)&&t.reduce((a,b)=>a+b,0)+12*(n-1)<=maks)break;
  }
  const g=Math.min(o.jarak||28,Math.max(8,(maks-t.reduce((a,b)=>a+b,0))/Math.max(1,n-1)));
  return baris.flatMap(([i,l],k)=>{
    const Y=y;y+=t[k]+g;
    return [...[].concat(o.alas(x,Y+1)),oIkon(i,x+11,Y+12,28,o.ic),oTulis(x+64,Y,w-64,24,l,{s:18,b:false,c:o.lc,satu:true}),
      oTeks(x+64,Y+24,w-64,m[k].h,m[k],{c:o.tc})];
  });
}

/* ===== Slide infografis umum =====
   W (kulit gaya): area, tk warna judul kecil, kaki, dan fungsi gambar foto/angka/waktu/poin/bahaya/apd/blok.
   Bagian yang kosong tidak digambar; sisanya menempati ruangnya. */
const adaKanan=s=>!!(s.bahaya||s.apd||s.poin);
const fotoKulit=(W,fotos,sf,x,y,w,h,px,py)=>pasangFoto(fotos,sf,x,y,w,h,{r:W.rFoto||0,sh:!!W.shFoto},px,py).flatMap(f=>W.bingkai?[...[].concat(W.bingkai(f)),f]:[f]);
const jarakFoto=W=>12+2*(W.pad||0);

/* Foto, angka, dan waktu dalam satu kolom: kartu di samping foto atau di bawahnya, mana yang fotonya lebih besar */
function kolomFoto(s,W,x,y,w,h){
  const kartu=[s.n&&W.angka,s.mulai&&W.waktu].filter(Boolean),g=16,p=W.pad||0,jf=jarakFoto(W),sisi=W.sisi||168;
  if(!s.fotos.length){const hk=Math.min(230,(h-g*(kartu.length-1))/Math.max(1,kartu.length)),y0=y+(h-hk*kartu.length-g*(kartu.length-1))/2;return kartu.flatMap((f,i)=>f(s,x,y0+i*(hk+g),w,hk))}
  if(!kartu.length)return fotoKulit(W,s.fotos,susunFoto(s.fotos,w-2*p,h-2*p,jf),x+p,y+p,w-2*p,h-2*p);
  const a=susunFoto(s.fotos,w-sisi-g-2*p,h-2*p,jf),b=susunFoto(s.fotos,w-2*p,h-(W.bawah||136)-g-2*p,jf);
  if(a.luas>=b.luas*0.9){
    const H=Math.max(a.h+2*p,Math.min(h,W.tinggi||400)),y0=y+(h-H)/2,cx=x+a.w+2*p+g,cw=w-a.w-2*p-g,hk=(H-g*(kartu.length-1))/kartu.length;
    return [...fotoKulit(W,s.fotos,a,x+p,y0+p,a.w,H-2*p),...kartu.flatMap((f,i)=>f(s,cx,y0+i*(hk+g),cw,hk))];
  }
  const hk=Math.min(h-b.h-2*p-g,190),y0=y+(h-b.h-2*p-g-hk)/2,wk=(w-g*(kartu.length-1))/kartu.length;
  return [...fotoKulit(W,s.fotos,b,x+p,y0+p,w-2*p,b.h),...kartu.flatMap((f,i)=>f(s,x+i*(wk+g),y0+b.h+2*p+g,wk,hk))];
}
const bagiTegak=(daftar,x,y,w,h,g,maks,f)=>{
  const n=daftar.length,hb=Math.min(maks,(h-g*(n-1))/n),y0=y+(h-hb*n-g*(n-1))/2;
  return daftar.flatMap((v,i)=>f(v,i,x,y0+i*(hb+g),w,hb));
};
/* Kolom kanan: poin materi, atau APD + bahaya + keterangan */
function kolomIsi(s,W,x,y,w,h){
  if(s.poin)return bagiTegak(s.poin,x,y,w,h,W.gPoin||20,W.hPoin||120,(t,i,a,b,c,d)=>W.poin(t,i,a,b,c,d));
  const p=W.padBlok||0,n=s.bahaya?s.bahaya.length:0,B=[];
  if(s.apd)B.push({min:126+p*1.5,maks:172+p*1.5,f:(a,b,c,d)=>[...judulKecil(W,'Alat pelindung diri',a,b,c),...blokApd(s.apd,a,b+38,c,d-38,W.apd)]});
  if(n)B.push({min:38+n*62+p*1.5,maks:38+n*(n<3?118:98)+p*1.5,f:(a,b,c,d)=>[...judulKecil(W,'Bahaya dan pencegahan',a,b,c),...bagiTegak(s.bahaya,a,b+40,c,d-40,10,108,(v,i,q,r,t,u)=>W.bahaya(v,q,r,t,u))]});
  if(W.balikBlok)B.reverse();
  if(s.rinci)B.push({min:66+p,maks:74+p,kecil:true,f:(a,b,c,d)=>blokKaki(s.rinci,a,b,c,d,W.kaki)});
  const g=p?16:14,ruang=h-g*(B.length-1),min=B.reduce((t,b)=>t+b.min,0),muai=B.reduce((t,b)=>t+b.maks-b.min,0);
  const k=Math.max(0,Math.min(1,(ruang-min)/muai)),tot=min+muai*k,jeda=Math.min(44,g+Math.max(0,ruang-tot)/(B.length+1));
  let yy=y+(h-tot-jeda*(B.length-1))/2;
  return B.flatMap(b=>{const hb=b.min+(b.maks-b.min)*k,q=b.kecil?p*0.5:p*0.75,o=[...(W.blok?[].concat(W.blok(x,yy,w,hb)):[]),...b.f(x+p,yy+q,w-2*p,hb-2*q)];yy+=hb+jeda;return o});
}
const judulKecil=(W,t,x,y,w)=>[oTulis(x,y,w,32,t,{s:W.serif?27:24,c:W.tk,serif:W.serif,b:!W.serif,satu:true})];
/* Hanya angka, waktu, dan keterangan (isian minimal): kartu besar di kiri, foto di kanan */
function infoLuas(s,W){
  const {x,y,w,h}=W.area,p=W.pad||0,g=18,kosong=!s.n&&!s.mulai&&!s.rinci;
  const sf=susunFoto(s.fotos,(kosong?w:w*(s.fotos.length>1?0.62:0.52))-2*p,h-2*p,jarakFoto(W));
  if(kosong)return fotoKulit(W,s.fotos,sf,x+p,y+p,w-2*p,h-2*p);
  /* Foto mendatar atau lebih dari satu: foto di atas, kartu berjajar di bawah, bila fotonya jadi lebih besar */
  const bw=susunFoto(s.fotos,w-2*p,h-150-g-2*p-(s.judul?72:0),jarakFoto(W));
  if(bw.luas>sf.luas*1.15){
    const tj=s.judul?72:0,K=[s.n&&((a,b,c,d)=>W.angka(s,a,b,c,d)),s.mulai&&((a,b,c,d)=>W.waktu(s,a,b,c,d)),
      s.rinci&&((a,b,c,d)=>[...(W.blok?[].concat(W.blok(a,b,c,d)):[]),...blokKaki(s.rinci,a+16,b+8,c-24,d-16,{...W.kaki,tegak:true,besar:s.rinci.length<2})])].filter(Boolean);
    const lk=(w-g*(K.length-1))/K.length,y0=y+tj+(h-tj-bw.h-2*p-g-150)/2;
    return [...(s.judul?[oTulis(x,y,w,60,s.judul,{s:W.serif?48:44,c:W.tj||W.tk,serif:W.serif,b:!W.serif,satu:true})]:[]),
      ...fotoKulit(W,s.fotos,bw,x+p,y0+p,w-2*p,bw.h),...K.flatMap((f,i)=>f(x+i*(lk+g),y0+bw.h+2*p+g,lk,150))];
  }
  const wk=s.fotos.length?Math.min(690,w-sf.w-2*p-44):w,xk=s.fotos.length?x+Math.max(0,(w-sf.w-2*p-44-wk)/2):x,out=[];
  const B=[];
  if(s.judul)B.push({h:64,f:(a,b,c,d)=>[oTulis(a,b,c,d,s.judul,{s:W.serif?48:44,c:W.tj||W.tk,serif:W.serif,b:!W.serif,satu:true})]});
  if(W.bulat&&s.n&&s.mulai)B.push({h:260,f:(a,b,c,d)=>{const l=Math.min(300,(c-g)/2),m=s.judul||s.rinci?a:a+(c-2*l-g)/2;return [...W.angka(s,m,b,l,d),...W.waktu(s,m+l+g,b,l,d)]}});
  else if(s.n)B.push({h:W.bulat?260:200,f:(a,b,c,d)=>W.angka(s,a,b,c,d)});
  if(s.mulai&&!(W.bulat&&s.n))B.push({h:W.bulat?260:150,f:(a,b,c,d)=>W.waktu(s,a,b,c,d)});
  if(s.rinci)B.push({h:s.rinci.length>1?84:108,f:(a,b,c,d)=>{const q=W.blok?20:0;return [...(W.blok?[].concat(W.blok(a,b,c,d)):[]),...blokKaki(s.rinci,a+q,b,c-2*q,d,{...W.kaki,besar:s.rinci.length<2})]}});
  const jml=()=>B.reduce((t,b)=>t+b.h,0)+g*(B.length-1),lebih=jml()-h,besar=B.find(b=>b.h>=200);
  if(lebih>0&&besar)besar.h-=lebih;
  const tot=jml();
  let yy=y+(h-tot)/2;
  B.forEach(b=>{out.push(...b.f(xk,yy,wk,b.h));yy+=b.h+g});
  return [...out,...fotoKulit(W,s.fotos,sf,x+w-sf.w-p,y+p,sf.w,h-2*p)];
}
function infoUmum(s,W){
  if(!adaKanan(s))return infoLuas(s,W);
  const {x,y,w,h}=W.area,wk=W.kiri||560,g=W.gKolom||40;
  return [...kolomFoto(s,W,x,y,wk,h),...kolomIsi(s,W,x+wk+g,y,w-wk-g,h)];
}

/* Satu tahap kegiatan: foto di samping keterangan atau di atasnya, mana yang fotonya lebih besar.
   Sisa lebar foto dipakai keterangan, jadi satu foto tegak pun tidak meninggalkan bidang kosong. */
function letakIsi(s,a,o){
  const ada=!!rapi(s.ket),pm=o.min||372,g=o.gap||36,jf=o.jarak||14,p=o.pad||0;
  const kb=tangga(26).filter(f=>f>=17).map(f=>muatTeks(s.ket,o.lebarKet,[f],1e4,{r:1.3,kata:true})).find(m=>m.h<=110)||muatTeks(s.ket,o.lebarKet,[17],1e4,{r:1.3});
  const hb=ada?Math.max(o.hMin||120,kb.h+(o.padKet||36)):(o.hKosong||o.hMin||96);
  const sm=susunFoto(s.fotos,a.w-pm-g-2*p,a.h-2*p,jf),bw=susunFoto(s.fotos,a.w-2*p,a.h-hb-(o.gapB||20)-2*p,jf);
  if(sm.luas>=bw.luas*0.96){
    const wp=Math.min(o.maks||620,a.w-sm.w-2*p-g),x0=a.x+(a.w-wp-g-sm.w-2*p)/2;
    return {samping:true,ada,panel:{x:x0,y:a.y,w:wp,h:a.h},sf:sm,foto:{x:x0+wp+g+p,y:a.y+p,w:sm.w,h:a.h-2*p}};
  }
  return {samping:false,ada,kb,panel:{x:a.x,y:a.y+a.h-hb,w:a.w,h:hb},sf:bw,foto:{x:a.x+p,y:a.y+p,w:a.w-2*p,h:a.h-hb-(o.gapB||20)-2*p}};
}
/* Judul dan keterangan bertumpuk, di tengah panel samping. Kembali: objek + batasnya */
function tumpukKet(s,x,y,w,h,o){
  const j=muatTeks(s.judul,w,tangga(o.sj||60),130,{b:!o.serif,serif:o.serif,r:1.08,kata:true,satuBaris:true});
  const k=muatTeks(s.ket,w,tangga(o.sk||28).filter(f=>f>=17),h-j.h-50,{r:1.34,kata:true});
  const tot=j.h+(k.baris.length?30+k.h:0),y0=y+(h-tot)*(o.py==null?0.5:o.py);
  return {y:y0,h:tot,objek:[oTeks(x,y0,w,j.h,j,{c:o.cj,serif:o.serif,ls:o.serif?0:-j.fz*0.02}),
    ...(o.garis&&k.baris.length?[oKotak(x,y0+j.h+12,64,4,o.garis)]:[]),
    ...(k.baris.length?[oTeks(x,y0+j.h+30,w,k.h,k,{c:o.ck})]:[])]};
}

/* Judul di kolom kiri slide lembar */
function judulLembar(s,w,o){
  const j=teksSatu(s.judul,w,o.sizes,{b:!o.serif,serif:o.serif,r:1.2});
  return [
    oTeks(48,112,w,j.h,j,{c:'#FFFFFF',serif:o.serif}),
    oKotak(48,112+j.h+14,64,4,o.garis),
    ...(s.hadir?[oTulis(48,112+j.h+40,w,96,String(s.hadir.n),{s:88,c:'#FFFFFF',r:1.05,satu:true}),
      oTulis(48,112+j.h+136,w,34,s.hadir.satuan+' hadir',{s:24,b:false,c:'#FFFFFF',satu:true})]:[])
  ];
}
/* Slide akhir: logo bagian + Beregu berdampingan, langsung di latar gelap tanpa alas */
function duaLogo(L,x,y,h,garis){
  const out=[];
  if(L.bagian){
    const u=pasLogo(L.bagian,420,h);
    out.push(oLogo(L.bagian,x,y+(h-u.h)/2,u.w,u.h));
    x+=u.w+h*0.24;
    out.push(oKotak(x,y+h*0.14,2,h*0.72,garis));
    x+=2+h*0.24;
  }
  const ik=h*0.56,fz=Math.round(h*0.27);
  out.push({t:'ikon',x,y:y+(h-ik)/2,w:ik,h:ik},
    oTeks(x+ik+16,y+(h-60)/2,300,60,teksSatu('Beregu',300,[fz],{b:true,r:1.2}),{c:'#FFFFFF',va:'middle'}));
  return out;
}

/* ===== Hiasan (digambar kode, tanpa berkas gambar) ===== */
function jalurKilang(w,h){
  let s=7,p='';
  const r=()=>(s=(s*9301+49297)%233280)/233280;
  for(let x=10;x<w-40;){
    const ww=22+r()*44,hh=h*(0.25+r()*0.68),y=h-hh;
    if(r()>0.28){
      p+=`M${x} ${h}V${y+ww/2}a${ww/2} ${ww/2} 0 0 1 ${ww} 0V${h}`;
      for(let k=1;k<5;k++){const yy=y+hh*k/5;p+=`M${x-7} ${yy}h${ww+14}M${x-7} ${yy}v-11h${ww+14}v11`}
      x+=ww+20+r()*22;
    }else{
      const tw=ww*2.4,th=h*0.26;
      p+=`M${x} ${h}v${-th}q${tw/2} -22 ${tw} 0v${th}M${x} ${h-th*0.5}h${tw}`;
      x+=tw+18;
    }
  }
  for(let i=0;i<3;i++)p+=`M0 ${h-26-i*12}H${w}`;
  return p;
}
function lukisKilang(ctx,x,y,w,h){
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.translate(x,y);
  ctx.globalAlpha=0.2;ctx.strokeStyle='#9DC0F0';ctx.lineWidth=1.6;
  ctx.stroke(new Path2D(jalurKilang(w,h)));
  ctx.restore();
}
function gradBiru(ctx,x,y,w,h){
  const k=2*w*h/(w*w+h*h);
  const g=ctx.createLinearGradient(x,y,x+h*k,y+w*k);
  g.addColorStop(0,'#134A94');g.addColorStop(0.85,'#071F47');
  return g;
}
const arang=a=>`rgba(18,22,27,${a})`;
const geser=(x,y,pts)=>pts.map(([a,b])=>[x+a,y+b]);

/* ===== GAYA A: Garis Miring ===== */
const WA={bt:'#0B2E63',m:'#D7263D',h:'#8DB92E',ab:'#EDF1F6',tk:'#33404F'};
const kakiA=s=>[
  oKotak(0,672,SW,48,'#FFFFFF'),
  oPoli([[1128,672],[1280,672],[1280,720],[1110,720]],WA.bt),
  oPoli([[1106,672],[1118,672],[1100,720],[1088,720]],WA.m),
  oPoli([[1086,672],[1098,672],[1080,720],[1068,720]],WA.h),
  oTeks(48,684,1000,24,teksSatu(s.kaki,1000,[18,16,14]),{c:'#5A6573',va:'middle'}),
  oTeks(1130,684,124,24,teksSatu(`${s.hal} / ${s.total}`,124,[19]),{c:'#FFFFFF',al:'right',va:'middle',b:true})
];
const kulitA={
  area:{x:48,y:104,w:1184,h:548},tk:WA.bt,tj:WA.bt,
  angka:(s,x,y,w,h)=>[oKotak(x,y,w,h,WA.bt),oKotak(x,y,w,6,WA.m),...blokAngka(s,x+22,y+12,w-40,h-18,{c:'#FFFFFF',tc:'#FFFFFF',ic:'#9DC0F0'})],
  waktu:(s,x,y,w,h)=>[oKotak(x,y,w,h,'#FFFFFF'),oKotak(x,y,w,6,WA.h),...blokWaktu(s,x+18,y+8,w-36,h-12,{c:WA.bt,tc:WA.bt,lc:'#5A6573'})],
  poin:(t,i,x,y,w,h)=>[oKotak(x,y,w,h,'#FFFFFF'),oKotak(x,y,76,h,i%2?WA.bt:'#C21F35'),oTulis(x,y,76,h,String(i+1),{s:40,c:'#FFFFFF',al:'center'}),oTulis(x+98,y+6,w-112,h-12,t,{s:28,c:WA.tk})],
  bahaya:(b,x,y,w,h)=>[oKotak(x,y,w,h,'#FFFFFF'),oPoli([[x,y],[x+w*0.44,y],[x+w*0.44-18,y+h],[x,y+h]],WA.bt),...duaBahaya(b,x,y,w,h,{a:'#FFFFFF',b:WA.tk,ia:'#FFB2BC',ib:'#4F7A0C'})],
  apd:{alas:(cx,y,d)=>oBulat(cx-d/2,y,d,WA.bt),c:'#FFFFFF',tc:WA.tk},
  kaki:{ic:'#C21F35',lc:'#5A6573',tc:WA.bt}
};
/* Bahaya di kiri, pencegahan di kanan; salah satunya boleh kosong */
function duaBahaya(b,x,y,w,h,o){
  const p=o.p||14,wk=w*(o.bagi||0.44),ik=Math.min(30,h*0.5),kosong=!b.a||!b.b;
  if(kosong){const c=o.satu||o.a;return [oIkon(b.a?'awas':'aman',x+p,y+(h-ik)/2,ik,o.ia),oTulis(x+p+ik+10,y+3,wk-p*2-ik-12,h-6,b.a||b.b,{s:22,c,r:1.1})]}
  return [oIkon('awas',x+p,y+(h-ik)/2,ik,o.ia),oTulis(x+p+ik+10,y+3,wk-p-ik-24,h-6,b.a,{s:22,c:o.a,r:1.1}),
    oIkon('aman',x+wk+(o.jb||8),y+(h-ik)/2,ik,o.ib),oTulis(x+wk+(o.jb||8)+ik+10,y+3,w-wk-(o.jb||8)-ik-22,h-6,b.b,{s:22,b:false,c:o.b,r:1.1})];
}
const gayaA={
  sampul(s,L){
    const p=arahSampul(s,624,700,400,530),b=SW-p.w-94,ms=p.tegak?60:150,a=b+ms,wj=b+ms*0.4-64;
    const g=(x1,x2,c)=>oPoli([[a+x1,96],[a+x2,96],[b+x2,720],[b+x1,720]],c);
    const ghk=s.jenis==='ghk',info=ghk&&muatTeks([{teks:s.baris[1][2],b:true},{teks:'Unit '+s.baris[0][2]},{teks:'Shift '+s.baris[2][2]}],b-70,[26,23,20,18,16,14],196,{r:1.46});
    const j=ghk?judulTetap(s.judulSempit,84,86):muatTeks(s.judul,wj,tangga(78).filter(f=>f>=26),250,{b:true,r:1.08,kata:true});
    return [
      ...(s.foto?[oFoto(s.foto,{x:SW-p.w,y:96,w:p.w,h:624})]:[oKotak(SW-p.w,96,p.w,624,WA.ab),oIkon(IKON_JENIS[s.jenis],SW-p.w/2-90,300,220,'#B9C6D6',1.2)]),
      oLatar(0,96,a+2,624,true,ctx=>{
        ctx.beginPath();ctx.moveTo(0,96);ctx.lineTo(a+1,96);ctx.lineTo(b+1,720);ctx.lineTo(0,720);ctx.closePath();
        ctx.fillStyle=gradBiru(ctx,0,96,a,624);ctx.fill();
        lukisKilang(ctx,b-280,520,290,200);
      }),
      g(0,24,'#FFFFFF'),g(24,52,WA.m),g(52,66,'#FFFFFF'),g(66,94,WA.h),
      oPoli([[1280,566],[1280,720],[1223,720]],WA.bt),
      ...kepalaSlide(s,L,96,WA.bt),
      oTeks(56,166,480,36,teksSatu(s.atas,480,[26]),{c:'#BCD3F3',b:true}),
      oTeks(54,208,wj+10,258,j,{c:'#FFFFFF',ls:-j.fz*0.02}),
      ...(ghk?[oTeks(56,500,b-70,info.h,info,{c:'#FFFFFF'})]
        :barisInfo(s.baris,56,478,b-76,210,{alas:(x,y)=>oBulat(x,y,50,'#FFFFFF'),ic:WA.bt,lc:'#BCD3F3',tc:'#FFFFFF',jarak:20}))
    ];
  },
  isi(s,L){
    const t=letakIsi(s,{x:48,y:104,w:1184,h:548},{min:400,lebarKet:704}),dasar=[
      oKotak(0,84,SW,588,WA.ab),
      oPoli([[900,84],[1280,84],[1280,672],[684,672]],'#E2E9F2'),
      ...kepalaSlide(s,L,84,WA.bt)];
    if(t.samping){
      const x=t.panel.x+t.panel.w,k=muatTeks(s.ket,t.panel.w-34,tangga(38).filter(f=>f>=17),t.panel.w>480?330:420,{r:1.36,kata:true}),yk=184+Math.max(0,(468-k.h)*0.38);
      return [...dasar,
        oPoli([[0,84],[x-60,84],[x-88,160],[0,160]],WA.bt),
        oPoli([[x-48,84],[x-32,84],[x-60,160],[x-76,160]],WA.m),
        oPoli([[x-20,84],[x-4,84],[x-32,160],[x-48,160]],WA.h),
        oTulis(48,94,x-150,56,s.judul,{s:42,c:'#FFFFFF',satu:true}),
        ...(k.baris.length?[oKotak(48,yk-4,8,Math.max(60,k.h+8),WA.m),oTeks(76,yk,t.panel.w-34,k.h,k,{c:WA.tk})]:[]),
        ...pasangFoto(s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),...kakiA(s)];
    }
    const k=muatTeks(s.ket,704,[23,21,19,18],76,{r:1.3});
    const tinggi=k.h>76;
    const fy=tinggi?94+k.h+18:182;
    return [
      ...dasar,
      oPoli([[0,84],[440,84],[412,160],[0,160]],WA.bt),
      oPoli([[452,84],[468,84],[440,160],[424,160]],WA.m),
      oPoli([[480,84],[496,84],[468,160],[452,160]],WA.h),
      oTeks(48,94,364,56,teksSatu(s.judul,364,[42,36,32,28],{b:true,r:1.15}),{c:'#FFFFFF',va:'middle'}),
      ...(k.baris.length?[oTeks(528,tinggi?94:84,704,tinggi?k.h:76,k,{c:WA.tk,va:tinggi?'top':'middle'})]:[]),
      ...kisiFoto(s.fotos,48,fy,1184,652-fy,12),
      ...kakiA(s)
    ];
  },
  info:(s,L)=>[oKotak(0,84,SW,588,WA.ab),oPoli([[900,84],[1280,84],[1280,672],[684,672]],'#E2E9F2'),...kepalaSlide(s,L,84,WA.bt),...infoUmum(s,kulitA),...kakiA(s)],
  duo(s,L){
    const uk=q=>muatTeks(q.ket,544,[23,21,19,18],84,{r:1.3});
    const a=uk(s.kiri),b=uk(s.kanan),kh=Math.max(a.h,b.h);
    const fh=374-(kh?Math.max(0,kh-84):-84); /* tanpa keterangan: foto memakai ruangnya */
    const sisi=(x,c,q,k)=>[
      oKotak(x,108,580,544,'#FFFFFF'),
      oPoli(geser(x,108,[[0,0],[250,0],[229,56],[0,56]]),c),
      oPoli(geser(x,108,[[260,0],[270,0],[249,56],[239,56]]),c),
      oTeks(x+22,108,200,56,teksSatu(q.judul,200,[28],{b:true}),{c:'#FFFFFF',va:'middle'}),
      ...kisiFoto(q.fotos,x+14,178,552,fh,10),
      ...(k.baris.length?[oTeks(x+18,178+fh+12,544,k.h,k,{c:WA.tk})]:[])
    ];
    return [oKotak(0,84,SW,588,WA.ab),...kepalaSlide(s,L,84,WA.bt),
      ...sisi(48,'#C21F35',s.kiri,a),...sisi(652,'#4F7A0C',s.kanan,b),...kakiA(s)];
  },
  lembar(s,L){
    return [
      oKotak(0,84,SW,588,WA.ab),
      ...kepalaSlide(s,L,84,WA.bt),
      oPoli([[0,84],[300,84],[264,672],[0,672]],WA.bt),
      oPoli([[310,84],[322,84],[286,672],[274,672]],WA.m),
      oPoli([[332,84],[344,84],[308,672],[296,672]],WA.h),
      ...judulLembar(s,212,{sizes:[42,36,32,28,25],garis:WA.m}),
      ...fotoLembar(s.fotos),
      ...kakiA(s)
    ];
  },
  tutup(s,L){
    const sub=muatTeks(s.sub,900,[26,23,20],160,{r:1.46});
    const out=[oLatar(0,0,SW,SH,false,ctx=>{
      ctx.fillStyle=gradBiru(ctx,0,0,SW,SH);ctx.fillRect(0,0,SW,SH);
      lukisKilang(ctx,560,330,720,390);
    })];
    if(L.gelap){
      const u=pasLogo(L.gelap,270,78);
      out.push(oPoli([[870,0],[888,0],[847,112],[829,112]],WA.m),
        oPoli([[840,0],[858,0],[817,112],[799,112]],WA.h),
        oLogo(L.gelap,SW-40-u.w,(112-u.h)/2,u.w,u.h));
    }else if(L.kanan){
      const u=pasLogo(L.kanan,270,78);
      out.push(oPoli([[900,0],[1280,0],[1280,112],[859,112]],'#FFFFFF'),
        oPoli([[870,0],[888,0],[847,112],[829,112]],WA.m),
        oPoli([[840,0],[858,0],[817,112],[799,112]],WA.h),
        oLogo(L.kanan,SW-40-u.w,(112-u.h)/2,u.w,u.h));
    }else out.push(oPoli([[1180,0],[1204,0],[1163,112],[1139,112]],WA.m),oPoli([[1220,0],[1244,0],[1203,112],[1179,112]],WA.h));
    out.push(...duaLogo(L,72,96,184,'#5F83B4'),
      oTeks(68,348,900,116,judulTetap([s.judul],100,110),{c:'#FFFFFF',ls:-3}),
      oPoli([[72,482],[192,482],[188,492],[72,492]],WA.m),
      oPoli([[200,482],[268,482],[264,492],[196,492]],WA.h),
      oTeks(72,516,900,sub.h,sub,{c:'#D5E3F7'}));
    return out;
  }
};

/* ===== GAYA B: Layar Gelap ===== */
const WB={g:'#12161B',g2:'#2B333B',o:'#F26B1D',a:'#AEB7C0',tk:'#D3D9DF',tepi:'#8A96A2'};
const kakiB=s=>[
  oTeks(48,682,1040,24,teksSatu(s.kaki,1040,[18,16,14]),{c:WB.a,va:'middle'}),
  oTeks(1112,682,120,24,teksSatu(`${s.hal} / ${s.total}`,120,[19]),{c:'#FFFFFF',al:'right',va:'middle',b:true})
];
/* Garis tepi tipis terang supaya foto gelap tidak tenggelam; warna foto tidak diubah */
const fotoB=(fotos,x,y,w,h)=>kisiFoto(fotos,x,y,w,h,6).flatMap(f=>[oKotak(f.x-1.5,f.y-1.5,f.w+3,f.h+3,WB.tepi),f]);
const kulitB={
  area:{x:40,y:104,w:1200,h:560},tk:'#FFFFFF',tj:'#FFFFFF',rFoto:0,
  bingkai:f=>oKotak(f.x-1.5,f.y-1.5,f.w+3,f.h+3,WB.tepi),
  angka:(s,x,y,w,h)=>[oKotak(x,y,w,h,'#B94506'),...blokAngka(s,x+22,y+8,w-40,h-16,{c:'#FFFFFF',tc:'#FFFFFF',ic:'#FFD9C2'})],
  waktu:(s,x,y,w,h)=>[oKotak(x,y,w,h,WB.g2),...blokWaktu(s,x+18,y+8,w-36,h-16,{c:WB.o,tc:'#FFFFFF',lc:WB.a})],
  poin:(t,i,x,y,w,h)=>[oKotak(x,y,w,h,WB.g2),oKotak(x,y,10,h,WB.o),oTulis(x+24,y,60,h,String(i+1),{s:50,c:WB.o}),oTulis(x+96,y+6,w-112,h-12,t,{s:28,c:'#FFFFFF'})],
  bahaya:(b,x,y,w,h)=>[oKotak(x,y,w,h,WB.g2),oKotak(x,y,8,h,WB.o),...duaBahaya(b,x+8,y,w-8,h,{a:'#FFFFFF',b:WB.tk,ia:WB.o,ib:'#8FD19E'})],
  apd:{alas:(cx,y,d)=>oKotak(cx-d/2,y,d,d,WB.o),c:'#12161B',tc:WB.tk},
  kaki:{ic:WB.o,lc:WB.a,tc:'#FFFFFF'}
};
const gayaB={
  sampul(s,L){
    const p=arahSampul(s,632,s.foto&&s.foto.w/s.foto.h<1.5?800:900,380,540),x0=SW-p.w,n=s.baris.length,lk=n>2?284:430,ghk=s.jenis==='ghk',lj=p.tegak?760:570;
    const kolom=s.baris.flatMap(([,l,v],i)=>{
      const m=muatTeks(v,lk,[32,28,24,21,18,16,14],88,{b:true,r:1.22,kata:true});
      return [oTeks(56+i*(lk+16),586,lk,28,teksSatu(l,lk,[20]),{c:WB.a}),oTeks(56+i*(lk+16),616,lk,m.h,m,{c:'#FFFFFF'})];
    });
    const j=ghk?judulTetap(s.judulLebar,108,106):muatTeks(s.judul,lj,tangga(96).filter(f=>f>=34),212,{b:true,r:1.02,kata:true});
    return [
      oLatar(0,88,SW,632,false,(ctx,foto)=>{
        ctx.fillStyle=WB.g;ctx.fillRect(0,88,SW,632);
        gambarFotoKeBox(ctx,foto,{x:x0,y:88,w:p.w,h:632,crop:true});
        if(!foto)lukisIkon(ctx,IKON_JENIS[s.jenis],860,190,320,'#39434D',1.1);
        let g=ctx.createLinearGradient(x0-1,0,SW,0);
        if(p.tegak){g.addColorStop(0,arang(1));g.addColorStop(0.45,arang(0));ctx.fillStyle=arang(1);ctx.fillRect(0,88,x0,632)}
        else{g.addColorStop(0,arang(1));g.addColorStop(0.18,arang(0.8));g.addColorStop(0.5,arang(0));ctx.fillStyle=arang(1);ctx.fillRect(0,88,x0,632)}
        ctx.fillStyle=g;ctx.fillRect(x0-1,88,SW,632);
        g=ctx.createLinearGradient(0,88,0,720);
        g.addColorStop(0.5,arang(0));g.addColorStop(1,arang(0.95));
        ctx.fillStyle=g;ctx.fillRect(0,88,SW,632);
      },s.foto),
      ...kepalaSlide(s,L,88,'#1B2430'),
      oKotak(56,178,88,8,WB.o),
      oTeks(50,206,ghk?900:lj+10,212,j,{c:'#FFFFFF',ls:-j.fz*0.04}),
      oTeks(56,438,700,40,teksSatu(s.atas,700,[28]),{c:'#E4E8EC'}),
      oKotak(56,570,880,2,'#69727B'),
      ...kolom
    ];
  },
  info:(s,L)=>[oKotak(0,84,SW,636,WB.g),...kepalaSlide(s,L,84,'#1B2430'),...infoUmum(s,kulitB),...kakiB(s)],
  isi(s,L){
    const t=letakIsi(s,{x:48,y:108,w:1228,h:540},{min:380,lebarKet:672,gap:40,jarak:6});
    if(t.samping){
      const xf=t.panel.x+t.panel.w+20,q=tumpukKet(s,48,112,xf-88,532,{cj:'#FFFFFF',ck:WB.tk,sj:72,sk:28});
      return [oKotak(0,84,SW,636,WB.g),...kepalaSlide(s,L,84,'#1B2430'),oKotak(xf,84,SW-xf,588,WB.g2),oKotak(0,q.y-6,12,q.h+12,WB.o),...q.objek,
        ...pasangFoto(s.fotos,susunFoto(s.fotos,SW-xf-12,576,6),xf+6,90,SW-xf-12,576).flatMap(f=>[kulitB.bingkai(f),f]),...kakiB(s)];
    }
    let kx=560,k=muatTeks(s.ket,672,[25],110,{r:1.35});
    if(k.h>70){kx=400;k=muatTeks(s.ket,832,[25,23,21,19,18],122,{r:1.3})}
    const ph=Math.max(134,k.h+20),fy=84+ph;
    return [
      oKotak(0,84,SW,636,WB.g),
      ...kepalaSlide(s,L,84,'#1B2430'),
      oKotak(0,84,12,ph,WB.o),
      oTeks(48,84,kx-72,ph,teksSatu(s.judul,kx-72,[62,54,46,40,34,30],{b:true,r:1.1}),{c:'#FFFFFF',va:'middle',ls:-1.5}),
      ...(k.baris.length?[oTeks(kx,84,1232-kx,ph,k,{c:WB.tk,va:'middle'})]:[]),
      oKotak(0,fy,SW,648-fy,WB.g2),
      ...fotoB(s.fotos,4,fy+6,SW-8,636-fy),
      ...kakiB(s)
    ];
  },
  duo(s,L){
    const uk=q=>muatTeks(q.ket,558,[24,22,20,18],86,{r:1.3});
    const a=uk(s.kiri),b=uk(s.kanan),kh=Math.max(a.h,b.h);
    const fh=422-(kh?Math.max(0,kh-86):-86);
    const sisi=(x,c,q,k)=>{
      const tx=x?x+32:48;
      return [
        oKotak(x,84,638,68,c),
        oTeks(tx,84,400,68,teksSatu(q.judul,400,[34],{b:true}),{c:'#FFFFFF',va:'middle'}),
        oKotak(x,152,638,fh,WB.g2),
        ...fotoB(q.fotos,x+4,158,630,fh-12),
        ...(k.baris.length?[oTeks(tx,152+fh+14,558,k.h,k,{c:WB.tk})]:[])
      ];
    };
    return [oKotak(0,84,SW,636,WB.g),...kepalaSlide(s,L,84,'#1B2430'),
      ...sisi(0,'#46505A',s.kiri,a),...sisi(642,'#C24A08',s.kanan,b),...kakiB(s)];
  },
  lembar(s,L){
    return [
      oKotak(0,84,SW,636,WB.g),
      ...kepalaSlide(s,L,84,'#1B2430'),
      oKotak(0,84,12,588,WB.o),
      oKotak(332,84,SW-332,588,WB.g2),
      ...judulLembar(s,256,{sizes:[52,46,40,34,30],garis:WB.o}),
      ...fotoLembar(s.fotos).flatMap(f=>[oKotak(f.x-1.5,f.y-1.5,f.w+3,f.h+3,WB.tepi),f]),
      ...kakiB(s)
    ];
  },
  tutup(s,L){
    const sub=muatTeks(s.sub,900,[26,23,20],112,{r:1.4});
    const p=arahSampul(s,720,900,405,620);
    const out=[oLatar(0,0,SW,SH,false,(ctx,foto)=>{
      ctx.fillStyle=WB.g;ctx.fillRect(0,0,SW,SH);
      gambarFotoKeBox(ctx,foto,{x:SW-p.w,y:0,w:p.w,h:720,crop:true});
      const g=ctx.createLinearGradient(SW-p.w-1,0,SW,0);
      ctx.fillRect(0,0,SW-p.w,SH);g.addColorStop(0,arang(1));g.addColorStop(1,arang(0.6));
      ctx.fillStyle=g;ctx.fillRect(0,0,SW,SH);
    },s.foto)];
    /* Logo milik sendiri warnanya tidak diketahui: alas putih supaya terbaca; bilah oranye sama dengan kepala slide gaya ini */
    if(L.gelap)out.push(logoGelap(L.gelap));
    else if(L.kanan){const u=pasLogo(L.kanan,270,76);out.push(oKotak(928,0,12,112,WB.o),oKotak(940,0,340,112,'#FFFFFF'),oLogo(L.kanan,SW-40-u.w,(112-u.h)/2,u.w,u.h))}
    out.push(oKotak(56,138,88,8,WB.o),
      oTeks(48,168,1000,136,judulTetap([s.judul],128,136),{c:'#FFFFFF',ls:-5.7}),
      oTeks(56,328,900,sub.h,sub,{c:WB.tk}),
      oKotak(56,456,640,2,'#5B636B'),
      ...duaLogo(L,56,494,176,'#69727B'));
    return out;
  }
};

/* ===== GAYA C: Laporan Tahunan ===== */
const WC={h:'#0F3D33',t:'#A0602A',tm:'#D9A066',k:'#F4EFE5',a:'#5C625D',tk:'#333A36'};
const kakiC=(s,w=1040,terang=false)=>[
  oTeks(48,676,w,40,muatTeks(s.kaki,w,[18],40,{r:1.1}),{c:WC.a,va:'middle'}),
  oTeks(1112,684,120,24,teksSatu(`${s.hal} / ${s.total}`,120,[19]),{c:terang?'#E4EBE4':WC.a,al:'right',va:'middle',b:true})
];
const kulitC={
  area:{x:48,y:104,w:1184,h:556},tk:WC.h,tj:WC.h,serif:true,
  angka:(s,x,y,w,h)=>[oKotak(x,y,w,h,WC.h),...blokAngka(s,x+22,y+8,w-40,h-16,{c:'#FFFFFF',tc:'#FFFFFF',ic:WC.tm})],
  waktu:(s,x,y,w,h)=>[oKotak(x,y,w,h,'#FFFFFF'),...blokWaktu(s,x+18,y+8,w-36,h-16,{c:WC.t,tc:WC.h,lc:WC.a})],
  poin:(t,i,x,y,w,h)=>[oTulis(x,y,76,h,String(i+1),{s:60,c:WC.t}),oTulis(x+84,y+4,w-84,h-8,t,{s:30,b:false,c:WC.h,serif:true}),...(i?[oKotak(x,y-11,w,2,'#D8CDB8')]:[])],
  bahaya:(b,x,y,w,h)=>[oKotak(x,y,w,h,'#FFFFFF'),oKotak(x,y,5,h,WC.t),...duaBahaya(b,x+4,y,w-4,h,{a:WC.h,b:WC.tk,ia:WC.t,ib:'#2E7A5F'})],
  apd:{alas:(cx,y,d)=>oBulat(cx-d/2,y,d,WC.h),c:WC.k,tc:WC.tk},
  kaki:{ic:WC.t,lc:WC.a,tc:WC.h}
};
const gayaC={
  sampul(s,L){
    const ghk=s.jenis==='ghk',p=arahSampul(s,628,ghk?700:720,400,520),xf=SW-p.w,xp=xf-208;
    const kol=ghk?[['Unit',s.baris[0][2]],['Bagian dan shift',`${s.baris[1][2]}, ${s.baris[2][2]}`]]:s.baris.map(b=>[b[1],b[2]]);
    let m,t;
    for(const fz of [[36,28],[30,25],[25,22],[21,20],[18,18]]){
      m=kol.map((k,i)=>muatTeks(k[1],284,[kol.length>2?Math.min(26,fz[0]):fz[i?1:0]],1e4,{b:true,r:1.24,kata:true}));
      t=m.reduce((a,k)=>a+k.h+28,0)+16*(kol.length-1);
      if(t<=(kol.length>2?220:184))break;
    }
    /* Isian sangat panjang: panel hijau meninggi ke atas, teks tetap utuh */
    const ph=Math.max(250,t+48),py=SH-ph;
    let y=py+24;
    const isi=kol.flatMap(([l],i)=>{const o=[oTeks(xp+32,y,284,28,teksSatu(l,284,[21]),{c:WC.tm}),oTeks(xp+32,y+28,284,m[i].h,m[i],{c:'#FFFFFF'})];y+=m[i].h+44;return o});
    const wj=Math.min(680,xf-76),j=ghk?judulTetap(s.judulSempit,86,88,false):muatTeks(s.judul,wj,tangga(78).filter(f=>f>=28),py-216,{serif:true,r:1.1,kata:true});
    return [
      oKotak(0,92,SW,628,WC.k),
      ...(s.foto?[oFoto(s.foto,{x:xf,y:92,w:p.w,h:628})]:[oKotak(xf,92,p.w,628,'#DAD2BF'),oIkon(IKON_JENIS[s.jenis],xf+p.w/2-60,250,240,'#B7AC92',1.2)]),
      oKotak(xp,py,336,ph,WC.h),
      ...kepalaSlide(s,L,92,WC.h),
      oTeks(56,156,500,36,teksSatu(s.atas,500,[26]),{c:WC.t,b:true}),
      oTeks(52,200,ghk?540:wj,264,j,{c:WC.h,serif:true,ls:-j.fz*0.02}),
      ...(xp>330?[oKotak(56,508,Math.min(280,xp-112),2,WC.t)]:[]),
      ...(s.ringkas&&xp>330?[oTulis(56,526,Math.min(328,xp-76),60,s.ringkas,{s:24,b:false,c:WC.a,va:'top',r:1.3})]:[]),
      ...isi
    ];
  },
  info:(s,L)=>[oKotak(0,84,SW,588,WC.k),oKotak(0,672,SW,48,'#FFFFFF'),...kepalaSlide(s,L,84,WC.h),...infoUmum(s,kulitC),...kakiC(s)],
  isi(s,L){
    const t=letakIsi(s,{x:48,y:104,w:1184,h:548},{min:372,lebarKet:680,gap:48});
    if(t.samping){
      const xf=t.panel.x+t.panel.w+24,q=tumpukKet(s,56,112,xf-104,532,{cj:WC.h,ck:WC.tk,serif:true,sj:72,sk:28,garis:WC.t});
      return [oKotak(0,84,SW,636,'#FFFFFF'),...kepalaSlide(s,L,84,WC.h),oKotak(xf,84,SW-xf,588,WC.k),...q.objek,
        ...kisiFoto(s.fotos,xf+24,104,SW-xf-48,548,12),...kakiC(s)];
    }
    let kx=552,k=muatTeks(s.ket,680,[26],140,{r:1.35});
    if(k.h>72){kx=432;k=muatTeks(s.ket,800,[26,24,22,20,18],132,{r:1.3})}
    const lebih=Math.max(0,k.h-132);
    const kr=420-lebih,ty=526-lebih,th=132+lebih;
    return [
      oKotak(0,84,SW,636,'#FFFFFF'),
      ...kepalaSlide(s,L,84,WC.h),
      oKotak(0,84,SW,kr,WC.k),
      ...kisiFoto(s.fotos,48,103,1184,kr-38,12),
      oTeks(48,ty,kx-92,th,teksSatu(s.judul,kx-92,[76,64,56,48,42,36,32],{serif:true,r:1.2}),{c:WC.h,serif:true,va:'middle',ls:-1.2}),
      ...(k.baris.length?[oKotak(kx-32,ty+6,2,th-12,WC.t),oTeks(kx,ty,1232-kx,th,k,{c:WC.tk,va:'middle'})]:[]),
      ...kakiC(s)
    ];
  },
  duo(s,L){
    const uk=q=>muatTeks(q.ket,552,[24,22,20,18],104,{r:1.3});
    const a=uk(s.kiri),b=uk(s.kanan),kh=Math.max(a.h,b.h),lebih=kh?Math.max(0,kh-92):-90;
    const sisi=(x,gl,q,k)=>[
      ...kisiFoto(q.fotos,x,114,556,366-lebih,12),
      oTeks(x,490-lebih,540,60,teksSatu(q.judul,540,[48],{serif:true,r:1.2}),{c:gl?'#FFFFFF':WC.h,serif:true,va:'middle'}),
      oKotak(x,558-lebih,72,3,gl?WC.tm:WC.t),
      ...(k.baris.length?[oTeks(x,572-lebih,552,k.h,k,{c:gl?'#E4EBE4':WC.tk})]:[])
    ];
    return [oKotak(0,84,640,636,WC.k),oKotak(640,84,640,636,WC.h),...kepalaSlide(s,L,84,WC.h),
      ...sisi(42,false,s.kiri,a),...sisi(682,true,s.kanan,b),...kakiC(s,570,true)];
  },
  lembar(s,L){
    return [
      oKotak(0,84,SW,588,WC.k),
      oKotak(0,672,SW,48,'#FFFFFF'),
      ...kepalaSlide(s,L,84,WC.h),
      oKotak(0,84,332,588,WC.h),
      ...judulLembar(s,256,{sizes:[56,48,42,36,32],serif:true,garis:WC.tm}),
      ...fotoLembar(s.fotos),
      ...kakiC(s)
    ];
  },
  tutup(s,L){
    const sub=muatTeks(s.sub,900,[26,23,20],160,{r:1.46});
    const out=[oLatar(0,0,SW,SH,true,ctx=>{
      ctx.fillStyle=WC.h;ctx.fillRect(0,0,SW,SH);
      ctx.strokeStyle=WC.tm;ctx.lineWidth=1.4;
      for(let i=0;i<13;i++){ctx.globalAlpha=0.42-i*0.028;ctx.beginPath();ctx.arc(SW,SH,90+i*46,0,Math.PI*2);ctx.stroke()}
      ctx.globalAlpha=1;
    })];
    /* Logo milik sendiri warnanya tidak diketahui: alas putih supaya terbaca; lengkung bergaris emas mengikuti lingkaran di latar */
    if(L.gelap)out.push(logoGelap(L.gelap));
    else if(L.kanan){const u=pasLogo(L.kanan,270,76);out.push(alasLengkung(930,118,78,WC.tm),alasLengkung(933,115,75,'#FFFFFF'),oLogo(L.kanan,SW-40-u.w,(112-u.h)/2,u.w,u.h))}
    out.push(...duaLogo(L,72,88,180,WC.tm),
      oTeks(68,330,1000,140,judulTetap([s.judul],116,140,false),{c:'#FFFFFF',serif:true,ls:-3.5}),
      oKotak(72,490,120,3,WC.tm),
      oTeks(72,516,900,sub.h,sub,{c:'#DDE6DF'}));
    return out;
  }
};

/* ===== Bentuk dan bagian bersama gaya D sampai J ===== */
const n1=v=>Math.round(v*10)/10;
const heks=(x,y,w,c)=>{const h=w*0.866;return oPoli([[x+w*0.25,y],[x+w*0.75,y],[x+w,y+h/2],[x+w*0.75,y+h],[x+w*0.25,y+h],[x,y+h/2]],c)};
/* Pintu gapura: atas melengkung penuh (r = setengah lebar) atau lebih datar */
const jalurGapura=(x,y,w,h,r)=>{const k=r*0.448;return `M${n1(x)} ${n1(y+h)}V${n1(y+r)}C${n1(x)} ${n1(y+k)} ${n1(x+k)} ${n1(y)} ${n1(x+r)} ${n1(y)}H${n1(x+w-r)}C${n1(x+w-k)} ${n1(y)} ${n1(x+w)} ${n1(y+k)} ${n1(x+w)} ${n1(y+r)}V${n1(y+h)}Z`};
const gapura=(x,y,w,h,c,r=Math.min(w/2,h))=>oJalur(jalurGapura(x,y,w,h,r),c);
/* Empat sudut lengkung berjari-jari [kiri atas, kanan atas, kanan bawah, kiri bawah] */
const jalurSudut=(x,y,w,h,[a,b,c,d])=>{const X=x+w,Y=y+h,q=0.448;return `M${n1(x+a)} ${n1(y)}H${n1(X-b)}C${n1(X-b*q)} ${n1(y)} ${n1(X)} ${n1(y+b*q)} ${n1(X)} ${n1(y+b)}V${n1(Y-c)}C${n1(X)} ${n1(Y-c*q)} ${n1(X-c*q)} ${n1(Y)} ${n1(X-c)} ${n1(Y)}H${n1(x+d)}C${n1(x+d*q)} ${n1(Y)} ${n1(x)} ${n1(Y-d*q)} ${n1(x)} ${n1(Y-d)}V${n1(y+a)}C${n1(x)} ${n1(y+a*q)} ${n1(x+a*q)} ${n1(y)} ${n1(x+a)} ${n1(y)}Z`};
/* Balon percakapan: kotak bulat + ekor di bawah (kiri/kanan). Bukan bentuk bawaan PowerPoint, ekornya jelek di sana. */
const balon=(x,y,w,h,c,ekor='kiri',r=26)=>{
  const X=x+w,Y=y+h,e=Math.min(30,h*0.3);
  return oJalur(`M${n1(x+r)} ${n1(y)}H${n1(X-r)}Q${n1(X)} ${n1(y)} ${n1(X)} ${n1(y+r)}V${n1(Y-r)}Q${n1(X)} ${n1(Y)} ${n1(X-r)} ${n1(Y)}`
    +(ekor==='kanan'?`H${n1(X-r-6)}L${n1(X-r+6)} ${n1(Y+e)}L${n1(X-r-52)} ${n1(Y)}`:`H${n1(x+r+52)}L${n1(x+r-6)} ${n1(Y+e)}L${n1(x+r+6)} ${n1(Y)}`)
    +`H${n1(x+r)}Q${n1(x)} ${n1(Y)} ${n1(x)} ${n1(Y-r)}V${n1(y+r)}Q${n1(x)} ${n1(y)} ${n1(x+r)} ${n1(y)}Z`,c);
};
const ombak=(y,a,c)=>oJalur(`M0 ${y}C220 ${y-a} 420 ${y-a} 640 ${y}C860 ${y+a} 1060 ${y+a} 1280 ${y}V720H0Z`,c);
/* Foto sampul di dalam bentuk; tanpa foto: bentuk berwarna dengan ikon jenis laporan */
const fotoBentuk=(s,x,y,w,h,jalur,c,ci)=>s.foto?[oFoto(s.foto,{x,y,w,h},0,0,jalur?{bentuk:jalur}:{})]
  :[jalur?oJalur(jalur,c):oKotak(x,y,w,h,c),oIkon(IKON_JENIS[s.jenis],x+w/2-Math.min(w,h)*0.22,y+h/2-Math.min(w,h)*0.22,Math.min(w,h)*0.44,ci,1.3)];
const judulSampul=(s,x,y,w,h,c,o={})=>{const m=muatTeks(s.judul,w,tangga(o.s||64).filter(f=>f>=26),h,{b:!o.serif,serif:o.serif,r:1.1,kata:true});return oTeks(x,y,w,h,m,{c,serif:o.serif,ls:-m.fz*0.02,va:o.va})};
/* Judul tahap di kiri, keterangan di kanan */
function judulKet(s,x,y,w,h,o){
  const ada=!!rapi(s.ket),wj=o.wj||300;
  return [oTulis(x,y,ada?wj:w,h,s.judul,{s:o.s||48,c:o.cj,serif:o.serif,b:!o.serif,satu:true}),
    ...(ada?[oTulis(x+wj+(o.jeda||30),y,w-wj-(o.jeda||30),h,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:o.ck,r:1.3})]:[])];
}
/* Slide Terima kasih: logo bagian + Beregu, judul, keterangan, logo kanan */
function akhirSlide(s,L,o){
  const y=o.y||0,out=[];
  if(L.gelap)out.push(logoGelap(L.gelap));
  else if(L.kanan){const u=pasLogo(L.kanan,270,76);out.push(alasLengkung(930,118,75,'#FFFFFF'),oLogo(L.kanan,SW-40-u.w,(112-u.h)/2,u.w,u.h))}
  const x=o.x||72,w=o.w||800,m=muatTeks(s.sub,w,[26,23,21,19,17],o.hs||110,{r:1.36});
  return [...out,...duaLogo(L,x,90+y,o.logo||172,o.garis),
    oTulis(x-4,(o.yj||330)+y,w+60,130,s.judul,{s:o.s||104,c:o.cj||'#FFFFFF',serif:o.serif,b:!o.serif,satu:true,r:1.1}),
    oTeks(x+2,(o.ys||468)+y,w,m.h,m,{c:o.cs})];
}
/* Sebelum dan Sesudah berdampingan. W.duoJudul menggambar kepala sisi, W.duoKartu alasnya (boleh kosong). */
function duoUmum(s,W){
  const uk=q=>muatTeks(q.ket,540,[23,21,19,18,17],92,{r:1.3});
  const a=uk(s.kiri),b=uk(s.kanan),kh=Math.max(a.h,b.h),y0=W.duoY||104,bawah=W.duoBawah||700,yf=y0+78,hf=bawah-yf-(kh?kh+26:8);
  return [[40,s.kiri,a],[656,s.kanan,b]].flatMap(([x,q,k],i)=>[
    ...(W.duoKartu?[].concat(W.duoKartu(x,y0,584,bawah-y0,i)):[]),
    ...W.duoJudul(x,y0,584,q.judul,i),
    ...fotoKulit(W,q.fotos,susunFoto(q.fotos,556,hf,jarakFoto(W)),x+14,yf,556,hf),
    ...(k.baris.length?[oTeks(x+22,yf+hf+16,540,k.h,k,{c:W.duoKet||W.tk})]:[])
  ]);
}
const lembarUmum=(s,o={})=>fotoLembar(s.fotos,{x:o.x||460,y:o.y||104,w:o.w||790,h:o.h||596},{sh:true});
const hadirTeks=(s,x,y,w,o)=>s.hadir?[oTulis(x,y,w,o.h||120,String(s.hadir.n),{s:o.s||110,c:o.c,al:o.al,satu:true,r:1.05,ls:-4}),
  oTulis(x,y+(o.h||120),w,38,s.hadir.satuan+' hadir',{s:26,c:o.cs,al:o.al,satu:true})]:[];

/* ===== GAYA D: Gelombang ===== */
const WD={t:'#07474F',m:'#0E7F80',l:'#8FD3CC',bg:'#EEF8F7',o:'#FF7A59',i:'#3A1206'};
const kepalaD=(s,L)=>kepalaSlide(s,L,84,WD.t);
const tepiD=(X,c)=>oJalur(`M0 84H${X+60}C${X-50} 260 ${X+90} 480 ${X+10} 720H0Z`,c);
const kulitD={
  area:{x:48,y:104,w:1184,h:520},tk:WD.t,tj:WD.t,rFoto:24,shFoto:true,
  angka:(s,x,y,w,h)=>blokAngka(s,x,y,w,h,{c:WD.m,tc:WD.t,ic:WD.o}),
  waktu:(s,x,y,w,h)=>blokWaktu(s,x,y,w,h,{c:WD.m,tc:WD.t,lc:'#47666A'}),
  apd:{alas:(cx,y,d)=>oBulat(cx-d/2,y,d,WD.t),c:'#FFFFFF',tc:WD.t,maks:78},
  kaki:{ic:WD.o,lc:'#47666A',tc:WD.t},
  duoJudul:(x,y,w,t,i)=>[oKotak(x,y,300,60,i?WD.m:WD.t,{r:30}),oBulat(x+8,y+8,44,WD.o),oIkon(i?'aman':'awas',x+17,y+17,26,WD.i),oTulis(x+68,y,220,60,t,{s:30,c:'#FFFFFF',satu:true})]
};
const gayaD={
  sampul(s,L){
    const p=arahSampul(s,636,760,370,530),fx=SW-p.w,X=p.tegak?fx-40:fx-10,w=X-80;
    return [...fotoBentuk(s,fx-10,84,p.w+10,636,'',WD.m,WD.l),tepiD(X+44,WD.l),tepiD(X+22,WD.m),tepiD(X,WD.t),...kepalaD(s,L),
      judulSampul(s,56,142,w,190,'#FFFFFF',{s:p.tegak?62:56}),oKotak(58,346,72,8,WD.o,{r:4}),
      ...barisInfo(s.baris,56,390,w,290,{alas:(x,y)=>oBulat(x,y,50,WD.o),ic:WD.i,lc:WD.l,tc:'#FFFFFF'})];
  },
  isi(s,L){
    const t=letakIsi(s,{x:56,y:108,w:1184,h:580},{min:400,gap:70,lebarKet:820,gapB:44,hMin:130,hKosong:110,padKet:30}),f=fotoKulit(kulitD,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h);
    if(t.samping){
      const X=t.panel.x+t.panel.w;
      return [oKotak(0,0,SW,SH,WD.bg),tepiD(X+24,WD.l),tepiD(X,WD.t),...kepalaD(s,L),...tumpukKet(s,56,110,X-110,580,{cj:'#FFFFFF',ck:'#FFFFFF',garis:WD.o,sk:34}).objek,...f];
    }
    const y=t.panel.y+4;
    return [oKotak(0,0,SW,SH,WD.bg),ombak(y-22,34,WD.l),ombak(y,34,WD.t),...kepalaD(s,L),...judulKet(s,56,y+22,1168,t.panel.h-22,{cj:'#FFFFFF',ck:'#FFFFFF'}),...f];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,WD.bg),ombak(640,40,'#D3EDEA'),...kepalaD(s,L),...duoUmum(s,kulitD)],
  info(s,L){
    const bg=[oKotak(0,0,SW,SH,WD.bg)];
    if(!adaKanan(s))return [...bg,ombak(640,40,WD.l),ombak(662,40,WD.t),...kepalaD(s,L),...infoLuas(s,kulitD)];
    if(s.poin){
      const sf=susunFoto(s.fotos,620,388,16),xf=1240-sf.w,wl=(s.fotos.length?xf-40:1240)-48,n=s.poin.length,lg=1200/n,wa=s.n&&s.mulai?wl*0.44:wl;
      return [...bg,ombak(426,44,WD.l),ombak(452,44,WD.t),...kepalaD(s,L),
        ...(s.n?kulitD.angka(s,48,108,wa-20,260):[]),...(s.mulai?kulitD.waktu(s,s.n?48+wa:48,122,Math.min(420,s.n?wl-wa:wl),s.n?150:230):[]),
        ...fotoKulit(kulitD,s.fotos,sf,xf,104,sf.w,388),
        oJalur('M-20 566C160 506 330 626 480 578C630 530 760 526 900 578C1040 630 1180 616 1300 558',WD.m,8),
        ...s.poin.flatMap((p,i)=>{const cx=40+lg*(i+0.5);return [oBulat(cx-29,540,58,WD.o),oTulis(cx-29,540,58,58,String(i+1),{s:29,c:WD.i,al:'center'}),
          oTulis(cx-lg/2+10,604,lg-20,104,p,{s:n<3?30:25,c:'#FFFFFF',al:'center',va:'top'})]})];
    }
    const sf=susunFoto(s.fotos,470,580,14),xf=1240-sf.w,wl=(s.fotos.length?xf-44:1240)-48,nb=s.bahaya?s.bahaya.length:0;
    const hb=nb*66+(s.rinci?72:0),yW=hb?Math.max(418,Math.min(600,720-hb-36)):640,z=yW-50-100,luas=z>360;
    const atas=s.apd&&!luas&&s.apd.length>5?[...kulitD.angka(s,48,94,wl*0.46,108),...kulitD.waktu(s,48+wl*0.5,98,wl*0.5,104),...blokApd(s.apd,42,208,wl+12,z-104,kulitD.apd)]
      :s.apd&&!luas?[...kulitD.angka(s,48,100,220,z),...kulitD.waktu(s,320,104,wl-272,106),...blokApd(s.apd,300,212,wl-252,z-112,kulitD.apd)]
      :[...kulitD.angka(s,48,108,wl*0.44,s.apd?z*0.5:z),...kulitD.waktu(s,48+wl*0.5,108,wl*0.5,s.apd?z*0.5:z),...(s.apd?blokApd(s.apd,48,108+z*0.54,wl,z*0.44,kulitD.apd):[])];
    return [...bg,ombak(yW-26,44,WD.l),ombak(yW,44,WD.t),...kepalaD(s,L),...atas,
      ...(s.bahaya||[]).flatMap((b,i)=>{const y=yW+30+i*66,w=wl+4;return [oKotak(44,y,w,56,'#FFFFFF',{r:28,a:0.13}),oBulat(49,y+5,46,WD.o),oIkon(b.a?'awas':'aman',58,y+13,28,WD.i),
        ...(b.a&&b.b?[oTulis(110,y+3,w*0.4-60,50,b.a,{s:23,c:'#FFFFFF',r:1.08}),oIkon('kanan',44+w*0.42,y+16,24,WD.l),oTulis(44+w*0.42+40,y+3,w*0.58-62,50,b.b,{s:23,b:false,c:'#FFFFFF',r:1.08})]
          :[oTulis(110,y+3,w-90,50,b.a||b.b,{s:23,c:'#FFFFFF'})])]}),
      ...(s.rinci?blokKaki(s.rinci,52,yW+30+nb*66+2,wl,68,{ic:WD.l,lc:WD.l,tc:'#FFFFFF'}):[]),
      ...fotoKulit(kulitD,s.fotos,sf,xf,112,sf.w,580)];
  },
  lembar:(s,L)=>[oKotak(0,0,SW,SH,WD.bg),oJalur('M0 84H470C380 250 560 420 440 720H0Z',WD.l),oJalur('M0 84H440C350 250 530 420 410 720H0Z',WD.t),...kepalaD(s,L),
    oTulis(56,200,320,80,s.judul,{s:58,c:'#FFFFFF',satu:true}),...hadirTeks(s,56,300,300,{c:WD.l,cs:'#FFFFFF'}),...lembarUmum(s,{x:500,w:750})],
  tutup:(s,L)=>[oKotak(0,0,SW,SH,WD.t),ombak(560,70,WD.m),ombak(600,70,'#0A5A62'),...akhirSlide(s,L,{garis:WD.l,cs:WD.l,hs:80,yj:318,ys:448})]
};

/* ===== GAYA E: Lingkaran ===== */
const WE={m:'#D93A25',t:'#4A130C',p:'#FFD3BF',bg:'#FFF5EE',i:'#2B1613',a:'#7A5348'};
const kepalaE=(s,L)=>kepalaSlide(s,L,84,WE.t);
const diTengah=(x,y,w,h,f)=>{const d=Math.min(w,h);return f(x+(w-d)/2,y+(h-d)/2,d)};
const kulitE={
  bulat:true,  area:{x:36,y:108,w:1208,h:588},tk:WE.i,tj:WE.i,rFoto:30,shFoto:true,sisi:190,bawah:170,kiri:570,gKolom:48,
  angka:(s,x,y,w,h)=>diTengah(x,y,w,Math.min(h,240),(a,b,d)=>[oBulat(a,b+Math.max(0,h-240)/2,d,WE.m,{sh:true}),...blokAngka(s,a+d*0.12,b+Math.max(0,h-240)/2+d*0.1,d*0.76,d*0.74,{c:'#FFFFFF',tc:'#FFFFFF',ic:WE.p,al:'center'})]),
  waktu:(s,x,y,w,h)=>diTengah(x,y,w,Math.min(h,240),(a,b0,d)=>{const b=b0+Math.max(0,h-240)/2;return [oBulat(a,b,d,WE.t,{sh:true}),oIkon('jam',a+d/2-d*0.09,b+d*0.1,d*0.18,WE.p),
    oTulis(a+d*0.1,b+d*0.3,d*0.8,d*0.19,s.mulai,{s:d*0.17,c:'#FFFFFF',al:'center',satu:true}),oTulis(a+d*0.1,b+d*0.48,d*0.8,d*0.19,s.selesai,{s:d*0.17,c:'#FFFFFF',al:'center',satu:true}),
    oTulis(a+d*0.08,b+d*0.69,d*0.84,d*0.14,s.lama,{s:Math.max(16,d*0.1),b:false,c:WE.p,al:'center',satu:true})]}),
  poin:(t,i,x,y,w,h)=>{const d=Math.min(100,h);return [oBulat(x,y+(h-d)/2,d,i%2?WE.t:WE.m,{sh:true}),oTulis(x,y+(h-d)/2,d,d,String(i+1),{s:d*0.46,c:'#FFFFFF',al:'center'}),oTulis(x+d+26,y,w-d-26,h,t,{s:30,c:WE.i})]},
  bahaya:(b,x,y,w,h)=>{const d=Math.min(78,h);return [oKotak(x+d/2,y+(h-d)/2+4,w-d/2,d-8,'#FFFFFF',{r:(d-8)/2}),oBulat(x,y+(h-d)/2,d,WE.m),oIkon(b.a?'awas':'aman',x+d*0.24,y+(h-d)/2+d*0.22,d*0.52,'#FFFFFF'),
    ...(b.a&&b.b?[oTulis(x+d+12,y+3,w*0.34,h-6,b.a,{s:22,c:WE.i,r:1.1}),oIkon('kanan',x+d+w*0.34+16,y+h/2-12,24,WE.m),oTulis(x+d+w*0.34+52,y+3,w*0.66-d-74,h-6,b.b,{s:22,b:false,c:WE.i,r:1.1})]
      :[oTulis(x+d+12,y+3,w-d-40,h-6,b.a||b.b,{s:22,c:WE.i})])]},
  apd:{alas:(cx,y,d)=>oBulat(cx-d/2,y,d,WE.p),c:WE.t,tc:WE.i},
  kaki:{ic:WE.m,lc:WE.a,tc:WE.i},
  duoJudul:(x,y,w,t,i)=>[oBulat(x,y-4,70,i?WE.t:WE.m,{sh:true}),oIkon(i?'aman':'awas',x+18,y+13,34,'#FFFFFF'),oTulis(x+88,y,400,62,t,{s:36,c:WE.i,satu:true})]
};
const gayaE={
  sampul(s,L){
    const p=arahSampul(s,596,650,340,470),ar=s.foto?s.foto.w/s.foto.h:4/3,w=p.w,h=p.tegak?596:Math.max(390,Math.min(500,w/ar)),x=p.tegak?1236-w:1250-w,y=p.tegak?104:104+(596-h)/2;
    const wt=x-(p.tegak?110:70),d=p.tegak?150:170,r=Math.min(w/2,h/2,p.tegak?170:220);
    return [oKotak(0,0,SW,SH,WE.bg),oBulat(x-(p.tegak?120:-30),p.tegak?60:40,p.tegak?760:780,WE.p),...fotoBentuk(s,x,y,w,h,jalurSudut(x,y,w,h,[r,r,r,r]),WE.m,WE.p),
      ...(s.foto?[oBulat(x-d*(p.tegak?0.6:0.28),y+h-d*(p.tegak?1.2:0.95),d,WE.m,{sh:true}),oIkon(IKON_JENIS[s.jenis],x-d*(p.tegak?0.6:0.28)+d*0.24,y+h-d*(p.tegak?1.2:0.95)+d*0.24,d*0.52,'#FFFFFF',1.5)]:[]),
      ...kepalaE(s,L),judulSampul(s,56,140,wt,190,WE.i,{s:62}),oKotak(58,344,64,8,WE.m,{r:4}),
      ...barisInfo(s.baris,56,388,p.tegak?wt-40:Math.min(wt,440),290,{alas:(a,b)=>oBulat(a,b,50,WE.p),ic:WE.t,lc:WE.a,tc:WE.i})];
  },
  isi(s,L){
    const t=letakIsi(s,{x:40,y:108,w:1200,h:588},{min:380,maks:560,lebarKet:860,hMin:150,padKet:50,hKosong:130}),f=fotoKulit(kulitE,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel;
    if(t.samping){
      const k=muatTeks(s.ket,P.w-72,tangga(32).filter(f=>f>=17),340,{r:1.34,kata:true}),d=220,hk=k.baris.length?k.h+64:0,y0=P.y+(P.h-d-(hk?hk-24:0))/2;
      return [oKotak(0,0,SW,SH,WE.bg),oBulat(-190,150,700,WE.p),...kepalaE(s,L),...(hk?[oKotak(P.x,y0+d-24,P.w,hk,'#FFFFFF',{r:34,sh:true})]:[]),oBulat(P.x+18,y0,d,WE.m,{sh:true}),
        oTulis(P.x+30,y0+20,d-24,d-40,s.judul,{s:44,c:'#FFFFFF',al:'center'}),...(hk?[oTeks(P.x+36,y0+d+14,P.w-72,k.h,k,{c:WE.i})]:[]),...f];
    }
    const d=Math.min(176,P.h+6),y=P.y+P.h-d;
    return [oKotak(0,0,SW,SH,WE.bg),oBulat(-160,300,620,WE.p),oBulat(900,-60,560,WE.p),...kepalaE(s,L),...f,
      ...(t.ada?[oKotak(P.x+d/2,P.y+6,P.w-d/2,P.h-12,'#FFFFFF',{r:Math.min(50,P.h/2-6),sh:true}),oTulis(P.x+d+30,P.y+14,P.w-d-70,P.h-28,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:WE.i,r:1.3})]:[]),
      oBulat(P.x,y,d,WE.m,{sh:true}),oTulis(P.x+8,y+10,d-16,d-20,s.judul,{s:36,c:'#FFFFFF',al:'center'})];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,WE.bg),oBulat(-170,200,640,WE.p),oBulat(820,200,640,WE.p),...kepalaE(s,L),...duoUmum(s,kulitE)],
  info:(s,L)=>[oKotak(0,0,SW,SH,WE.bg),oBulat(-150,170,680,WE.p),...kepalaE(s,L),...infoUmum(s,kulitE)],
  lembar:(s,L)=>[oKotak(0,0,SW,SH,WE.bg),oBulat(560,60,800,WE.p),...kepalaE(s,L),oTulis(56,s.hadir?160:300,380,80,s.judul,{s:60,c:WE.i,satu:true}),
    ...(s.hadir?[oBulat(60,280,270,WE.m,{sh:true}),...hadirTeks(s,70,320,250,{c:'#FFFFFF',cs:'#FFFFFF',al:'center',h:130})]:[oKotak(58,392,64,8,WE.m,{r:4})]),...lembarUmum(s)],
  tutup:(s,L)=>[oKotak(0,0,SW,SH,WE.t),oBulat(760,240,640,'#6B1E13'),oBulat(900,380,360,WE.m),oBulat(820,300,120,WE.p),...akhirSlide(s,L,{garis:WE.p,cs:WE.p,w:700})]
};

/* ===== GAYA F: Kartu Melayang ===== */
const WF={b:'#1557D6',i:'#10233F',l:'#E8F0FF',a:'#57677D',m:'#BFD5FF'};
const kartuF=(x,y,w,h,c='#FFFFFF')=>oKotak(x,y,w,h,c,{r:26,sh:true});
/* Latar foto dikaburkan dengan mengecilkan lalu membesarkan lagi; filter kabur kanvas tidak ada di iPhone */
const latarF=(foto,a=0.5)=>oLatar(0,0,SW,SH,false,(ctx,im)=>{
  ctx.fillStyle='#2A3F5F';ctx.fillRect(0,0,SW,SH);
  if(im){
    let kecil=document.createElement('canvas');kecil.width=160;kecil.height=90;
    let g=kecil.getContext('2d');g.imageSmoothingQuality='high';gambarFotoKeBox(g,im,{x:0,y:0,w:160,h:90,crop:true});
    for(const [w,h] of [[64,36],[26,15],[64,36],[160,90],[480,270]]){const c=document.createElement('canvas');c.width=w;c.height=h;g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(kecil,0,0,w,h);kecil.width=kecil.height=0;kecil=c}
    ctx.drawImage(kecil,0,0,SW,SH);kecil.width=kecil.height=0;
  }
  ctx.fillStyle=`rgba(8,20,42,${a})`;ctx.fillRect(0,0,SW,SH);
},foto,0.5);
const kepalaF=(s,L)=>kepalaSlide(s,L,84,WF.i,{alas:kartuF(24,20,1232,84),y:20,tepi:56});
const kulitF={
  area:{x:40,y:128,w:1200,h:566},tk:WF.i,tj:'#FFFFFF',rFoto:18,pad:9,bingkai:f=>kartuF(f.x-9,f.y-9,f.w+18,f.h+18),sisi:176,kiri:560,gKolom:24,tinggi:460,balikBlok:true,padBlok:22,
  blok:(x,y,w,h)=>kartuF(x,y,w,h),
  angka:(s,x,y,w,h)=>[kartuF(x,y,w,h,WF.b),...blokAngka(s,x+22,y+10,w-40,h-20,{c:'#FFFFFF',tc:'#FFFFFF',ic:WF.m})],
  waktu:(s,x,y,w,h)=>[kartuF(x,y,w,h),...blokWaktu(s,x+20,y+8,w-40,h-16,{c:WF.b,tc:WF.i,lc:WF.a})],
  poin:(t,i,x,y,w,h)=>{const g=i%2?36:0,d=Math.min(76,h-30);return [kartuF(x+g,y,w-36,h),oKotak(x+g+20,y+(h-d)/2,d,d,WF.b,{r:20}),oTulis(x+g+20,y+(h-d)/2,d,d,String(i+1),{s:d*0.52,c:'#FFFFFF',al:'center'}),oTulis(x+g+d+42,y+8,w-d-98,h-16,t,{s:28,c:WF.i})]},
  bahaya:(b,x,y,w,h)=>[oKotak(x,y,w,h,WF.l,{r:18}),...duaBahaya(b,x,y,w,h,{a:WF.i,b:WF.i,ia:'#C2410C',ib:'#0B7D55',jb:0})],
  apd:{alas:(cx,y,d)=>oKotak(cx-d/2,y,d,d,WF.l,{r:d*0.26}),c:WF.b,tc:WF.i},
  kaki:{ic:WF.b,lc:WF.a,tc:WF.i},
  duoY:128,duoBawah:696,duoKet:WF.i,duoKartu:(x,y,w,h)=>kartuF(x,y,w,h),
  duoJudul:(x,y,w,t,i)=>[oKotak(x+16,y+14,48,48,i?'#0B7D55':'#C2410C',{r:15}),oIkon(i?'aman':'awas',x+26,y+24,28,'#FFFFFF'),oTulis(x+80,y+8,400,60,t,{s:34,c:WF.i,satu:true})]
};
const gayaF={
  sampul(s,L){
    const ar=s.foto?s.foto.w/s.foto.h:4/3,tegak=ar<0.95,k=tegak?Math.min(552/1,470/ar):Math.min(560,640/ar),fh=k,fw=k*ar,fx=1240-fw-9,fy=128+(566-fh)/2;
    const xk=40,wk=Math.min(700,fx-9-xk+(tegak?-24:18)),n=s.baris.length,hk=n>2?430:344,yk=128+(566-hk)/2;
    return [latarF(s.foto),...kepalaF(s,L),kartuF(fx-9,fy-9,fw+18,fh+18),...(s.foto?[oFoto(s.foto,{x:fx,y:fy,w:fw,h:fh,crop:false},0,0,{r:18})]:fotoBentuk(s,fx,fy,fw,fh,'',WF.b,WF.m)),
      kartuF(xk,yk,wk,hk),judulSampul(s,xk+36,yk+20,wk-64,146,WF.i,{s:58,va:'middle'}),
      ...barisInfo(s.baris,xk+36,yk+180,wk-64,hk-200,{alas:(a,b)=>oKotak(a,b,50,50,WF.l,{r:16}),ic:WF.b,lc:WF.a,tc:WF.i,jarak:22})];
  },
  isi(s,L){
    const t=letakIsi(s,kulitF.area,{min:380,maks:600,lebarKet:780,pad:9,jarak:34,gap:24,hMin:120,padKet:44,hKosong:100}),f=fotoKulit(kulitF,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel,bg=[latarF(s.fotos[0]),...kepalaF(s,L)];
    if(t.samping){
      const q=tumpukKet(s,P.x+36,P.y+36,P.w-68,P.h-72,{cj:WF.i,ck:WF.i,garis:WF.b,sk:32,sj:54}),h=Math.max(200,q.h+84);
      return [...bg,kartuF(P.x,q.y+q.h/2-h/2,P.w,h),...q.objek,...f];
    }
    return [...bg,...f,kartuF(P.x,P.y,P.w,P.h),oKotak(P.x+22,P.y+P.h/2-26,8,52,WF.b,{r:4}),...judulKet(s,P.x+50,P.y+12,P.w-80,P.h-24,{cj:WF.i,ck:WF.i,s:44})];
  },
  duo:(s,L)=>[latarF(s.kanan.fotos[0]),...kepalaF(s,L),...duoUmum(s,kulitF)],
  info:(s,L)=>[latarF(s.fotos[0]||null),...kepalaF(s,L),...infoUmum(s,kulitF)],
  lembar:(s,L)=>[latarF(null),...kepalaF(s,L),kartuF(48,s.hadir?190:320,380,s.hadir?310:150),oTulis(84,s.hadir?210:350,320,90,s.judul,{s:54,c:WF.i,satu:true}),...hadirTeks(s,84,300,310,{c:WF.b,cs:WF.a}),...lembarUmum(s,{y:126,h:574})],
  tutup:(s,L)=>[latarF(s.foto,0.72),kartuF(56,150,690,470,WF.b),...akhirSlide(s,L,{x:96,y:96,w:636,logo:158,yj:286,ys:400,s:88,garis:'#9DBEFF',cs:'#FFFFFF',hs:100})]
};

/* ===== GAYA G: Balon Bicara ===== */
const WG={k:'#FFC928',h:'#17181A',a:'#4C4530'};
const kepalaG=(s,L)=>kepalaSlide(s,L,84,WG.h);
const kulitG={
  area:{x:40,y:108,w:1200,h:584},tk:WG.h,tj:WG.h,rFoto:16,pad:10,bingkai:f=>oKotak(f.x-10,f.y-10,f.w+20,f.h+20,'#FFFFFF',{r:24}),sisi:196,kiri:566,gKolom:30,gPoin:38,hPoin:108,bawah:176,tinggi:470,
  blok:(x,y,w,h)=>oKotak(x,y,w,h,'#FFFFFF',{r:28}),padBlok:20,
  angka:(s,x,y,w,h)=>[balon(x,y,w,h-32,WG.h,'kiri'),...blokAngka(s,x+20,y+6,w-34,h-44,{c:WG.k,tc:'#FFFFFF',ic:WG.k})],
  waktu:(s,x,y,w,h)=>[balon(x,y,w,h-32,'#FFFFFF','kanan'),...blokWaktu(s,x+18,y+6,w-36,h-44,{c:WG.h,tc:WG.h,lc:WG.a})],
  poin:(t,i,x,y,w,h)=>{const g=i%2,X=x+(g?50:0),d=Math.min(70,h-24);return [balon(X,y,w-50,h,g?'#FFFFFF':WG.h,g?'kanan':'kiri',28),oBulat(X+18,y+(h-d)/2,d,WG.k),oTulis(X+18,y+(h-d)/2,d,d,String(i+1),{s:d*0.5,c:WG.h,al:'center'}),oTulis(X+d+36,y+6,w-d-110,h-12,t,{s:27,c:g?WG.h:'#FFFFFF'})]},
  apd:{alas:(cx,y,d)=>oBulat(cx-d/2,y,d,WG.k),c:WG.h,tc:WG.h},
  kaki:{ic:WG.h,lc:WG.a,tc:WG.h},
  duoJudul:(x,y,w,t,i)=>[balon(x,y,270,54,i?'#FFFFFF':WG.h,'kiri',22),oIkon(i?'aman':'awas',x+20,y+11,32,i?WG.h:WG.k),oTulis(x+66,y,190,54,t,{s:30,c:i?WG.h:'#FFFFFF',satu:true})]
};
const gayaG={
  sampul(s,L){
    const p=arahSampul(s,636,740,370,530),fx=SW-p.w,t=p.tegak,wb=fx-(t?60:-50)-48;
    return [oKotak(0,0,SW,SH,WG.k),...fotoBentuk(s,fx,84,p.w,636,'',WG.h,WG.k),oJalur(t?`M${fx-4} 84H${fx+60}C${fx+10} 260 ${fx+14} 520 ${fx+56} 720H${fx-4}Z`:`M${fx-4} 84H${fx+96}C${fx+20} 260 ${fx+36} 520 ${fx+100} 720H${fx-4}Z`,WG.k),...kepalaG(s,L),
      balon(48,130,wb,232,WG.h,'kiri',34),judulSampul(s,86,142,wb-70,208,WG.k,{s:66,va:'middle'}),
      ...barisInfo(s.baris,60,s.baris.length>2?430:450,fx-90,s.baris.length>2?262:230,{alas:(a,b)=>oBulat(a,b,50,WG.h),ic:WG.k,lc:WG.a,tc:WG.h})];
  },
  isi(s,L){
    const t=letakIsi(s,kulitG.area,{min:390,maks:600,lebarKet:780,pad:10,jarak:34,gap:40,gapB:24,hMin:140,padKet:64,hKosong:110}),f=fotoKulit(kulitG,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel,bg=[oKotak(0,0,SW,SH,WG.k),...kepalaG(s,L)];
    if(t.samping){
      const j=muatTeks(s.judul,P.w-90,tangga(54),90,{b:true,r:1.1,satuBaris:true,kata:true}),k=muatTeks(s.ket,P.w-72,tangga(32).filter(f=>f>=17),330,{r:1.34,kata:true}),hj=j.h+44,hk=k.baris.length?k.h+56:0,y0=P.y+(P.h-hj-(hk?hk+46:0)-20)/2;
      return [...bg,balon(P.x,y0,P.w-(hk?40:0),hj,WG.h,'kiri',30),oTeks(P.x+34,y0+22,P.w-90,j.h,j,{c:WG.k}),
        ...(hk?[balon(P.x,y0+hj+46,P.w,hk,'#FFFFFF','kanan',30),oTeks(P.x+36,y0+hj+74,P.w-72,k.h,k,{c:WG.h})]:[]),...f];
    }
    const h=P.h-28;
    return [...bg,...f,balon(P.x,P.y,t.ada?330:420,h,WG.h,'kiri',28),oTulis(P.x+24,P.y+4,t.ada?290:380,h-8,s.judul,{s:46,c:WG.k,satu:true}),
      ...(t.ada?[balon(P.x+354,P.y,P.w-354,h,'#FFFFFF','kanan',28),oTulis(P.x+386,P.y+8,P.w-414,h-16,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:WG.h,r:1.3})]:[])];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,WG.k),...kepalaG(s,L),...duoUmum(s,kulitG)],
  info(s,L){
    const bg=[oKotak(0,0,SW,SH,WG.k),...kepalaG(s,L)],W=kulitG;
    if(!adaKanan(s)||s.poin||!s.bahaya)return [...bg,...infoUmum(s,W)];
    /* Bahaya dan pencegahan sebagai tanya jawab, APD dalam satu kartu, keterangan di kiri bawah */
    const {x,y,w,h}=W.area,xk=x+W.kiri+W.gKolom,wk=w-W.kiri-W.gKolom,hl=s.rinci?h-66:h,ha=s.apd?(s.apd.length>6?176:206):0,n=s.bahaya.length,hr=Math.min(130,(h-ha-(ha?14:0))/n),y0=y+(h-ha-(ha?14:0)-hr*n)/2;
    return [...bg,...kolomFoto(s,W,x,y,W.kiri,hl),...(s.rinci?blokKaki(s.rinci,x+4,y+h-62,W.kiri,62,W.kaki):[]),
      ...s.bahaya.flatMap((b,i)=>{
        const Y=y0+i*hr,hb=Math.min(76,hr-44),wa=wk*0.43,satu=!b.a||!b.b;
        const kiri=(t,ik,W2)=>[balon(xk,Y,W2,hb,WG.h,'kiri',24),oIkon(ik,xk+16,Y+(hb-30)/2,30,WG.k),oTulis(xk+54,Y+3,W2-64,hb-6,t,{s:22,c:'#FFFFFF',r:1.08})];
        if(satu)return kiri(b.a||b.b,b.a?'awas':'aman',wk);
        return [...kiri(b.a,'awas',wa),balon(xk+wa+14,Y+20,wk-wa-14,hb,'#FFFFFF','kanan',24),oIkon('aman',xk+wa+28,Y+20+(hb-30)/2,30,WG.h),oTulis(xk+wa+66,Y+23,wk-wa-92,hb-6,b.b,{s:22,c:WG.h,r:1.08})];
      }),
      ...(s.apd?[W.blok(xk,y+h-ha-(y0-y),wk,ha),...judulKecil(W,'Alat pelindung diri',xk+26,y+h-ha-(y0-y)+10,wk-40),...blokApd(s.apd,xk+12,y+h-ha-(y0-y)+48,wk-24,ha-54,W.apd)]:[])];
  },
  lembar:(s,L)=>[oKotak(0,0,SW,SH,WG.k),...kepalaG(s,L),balon(48,s.hadir?160:280,390,s.hadir?330:140,WG.h,'kanan',40),oTulis(86,s.hadir?184:304,320,90,s.judul,{s:56,c:'#FFFFFF',satu:true}),...hadirTeks(s,86,280,320,{c:WG.k,cs:'#FFFFFF',h:130}),...lembarUmum(s)],
  tutup(s,L){
    const a=akhirSlide(s,L,{garis:'#6A6455',cs:'#E9E2CC',ys:556,yj:338,cj:WG.h});
    return [oKotak(0,0,SW,SH,WG.h),balon(64,318,760,180,WG.k,'kiri',40),...a.map(o=>o.t==='teks'&&o.m.par[0]&&o.m.par[0].teks===s.judul?{...o,x:106,c:WG.h}:o),
      balon(960,440,220,120,'#2B2C30','kanan',34),...[0,1,2].map(i=>oBulat(1017+i*42,489,22,WG.k))];
  }
};

/* ===== GAYA H: Alur ===== */
const WH={t:'#4B1D5E',o:'#F2874B',b:'#B4481A',l:'#F1E6F5',a:'#6C5675',i:'#2C1038'};
const kepalaH=(s,L)=>kepalaSlide(s,L,84,WH.t);
const alur=d=>oJalur(d,WH.o,16);
/* Titik di garis: angka atau ikon */
const titikH=(x,y,isi,c=WH.t,d=60)=>[oBulat(x-d/2-6,y-d/2-6,d+12,'#FFFFFF'),oBulat(x-d/2,y-d/2,d,c),typeof isi==='number'?oTulis(x-d/2,y-d/2,d,d,String(isi),{s:d*0.5,c:'#FFFFFF',al:'center'}):oIkon(isi,x-d*0.28,y-d*0.28,d*0.56,'#FFFFFF')];
const kulitH={
  area:{x:56,y:104,w:1164,h:510},tk:WH.t,tj:WH.t,rFoto:26,shFoto:true,
  angka:(s,x,y,w,h)=>blokAngka(s,x,y,w,h,{c:WH.t,tc:WH.i,ic:WH.o}),
  waktu:(s,x,y,w,h)=>blokWaktu(s,x,y,w,h,{c:WH.t,tc:WH.t,lc:WH.a}),
  kaki:{ic:WH.b,lc:WH.a,tc:WH.i},
  duoJudul(x,y,w,t,i){const m=oTulis(x+84,y,300,56,t,{s:36,c:i?WH.b:WH.t,satu:true});return [oKotak(x+36,y,72+lebarTeks(t,m.m.fz,true),56,'#FFFFFF',{r:28}),...titikH(x+36,y+28,i?'aman':'awas',i?WH.b:WH.t),m]}
};
const gayaH={
  sampul(s,L){
    const p=arahSampul(s,562,620,330,460),ar=s.foto?s.foto.w/s.foto.h:4/3,t=p.tegak,w=p.w,h=t?562:Math.max(350,Math.min(470,w/ar)),x=1204-w,y=t?112:118,r=t?100:120,yb=t?702:690;
    return [oKotak(0,0,SW,SH,'#FFFFFF'),...fotoBentuk(s,x,y,w,h,jalurSudut(x,y,w,h,[r,36,r,36]),WH.t,WH.o),
      alur(`M-20 ${t?640:650}H${n1(x-260)}C${n1(x-120)} ${t?640:650} ${n1(x-130)} ${yb} ${n1(x-20)} ${yb}H1130C1290 ${yb} 1246 560 1246 470V200`),oBulat(1228,172,36,WH.t),...kepalaH(s,L),
      judulSampul(s,56,130,x-100,190,WH.t,{s:62}),...barisInfo(s.baris,56,344,x-110,268,{alas:(a,b)=>oBulat(a,b,50,WH.t),ic:'#FFFFFF',lc:WH.a,tc:WH.i})];
  },
  isi(s,L){
    const n=s.tahap.length,t=letakIsi(s,{x:40,y:108,w:1200,h:584},{min:420,maks:620,lebarKet:1150,gap:30,hMin:150,padKet:92,hKosong:92,gapB:22}),f=fotoKulit(kulitH,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel;
    if(t.samping){
      /* Garis tegak: tahap lain kecil, tahap ini besar dengan keterangannya */
      const w=P.w-110,k=muatTeks(s.ket,w,tangga(32).filter(f=>f>=17),300,{r:1.32,kata:true}),ha=78+(k.baris.length?k.h+12:0),tot=ha+(n-1)*84,X=P.x+40;
      let y=P.y+(P.h-tot)/2;
      const isi=s.tahap.flatMap((v,i)=>{
        const ini=i===s.aktif,Y=y;y+=ini?ha+14:84;
        return ini?[...titikH(X,Y+36,i+1,WH.b,68),oTulis(X+64,Y,w,72,s.judul,{s:52,c:WH.t,satu:true}),...(k.baris.length?[oTeks(X+64,Y+80,w,k.h,k,{c:WH.i})]:[])]
          :[...titikH(X,Y+36,i+1,WH.t,44),oTulis(X+64,Y+12,w,48,v,{s:24,b:false,c:WH.a,satu:true})];
      });
      return [oKotak(0,0,SW,SH,'#FFFFFF'),oKotak(t.foto.x-50,84,SW-t.foto.x+50,636,WH.l),alur(`M${n1(X)} 84V720`),...kepalaH(s,L),...isi,...f];
    }
    const y=P.y+34,lg=Math.min(300,900/n);
    return [oKotak(0,0,SW,SH,'#FFFFFF'),alur(`M-20 ${n1(y)}H1300`),...kepalaH(s,L),...f,
      ...s.tahap.flatMap((v,i)=>{const ini=i===s.aktif,X=84+i*lg,m=oTulis(X+42,y-26,lg-84,52,ini?s.judul:v,{s:ini?34:22,b:ini,c:ini?WH.t:WH.a,satu:true}),lb=lebarTeks(ini?s.judul:v,m.m.fz,ini)+22;return [oKotak(X,y-24,lb+40,48,'#FFFFFF',{r:24}),...titikH(X,y,i+1,ini?WH.b:WH.t,ini?60:44),m]}),
      ...(t.ada?[oTulis(56,y+38,1168,P.h-74,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:WH.i,r:1.3})]:[])];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,'#FFFFFF'),oKotak(640,84,640,636,WH.l),alur('M-20 132H1300'),...kepalaH(s,L),...duoUmum(s,kulitH)],
  info(s,L){
    const W=kulitH,bg=[oKotak(0,0,SW,SH,'#FFFFFF')];
    const atas=(x,y,w)=>{const dua=s.n&&s.mulai,lg=dua?w/2:w;return [...(s.n?[...blokAngka(s,x,y-152,lg-24,104,{c:WH.t,tc:WH.i,ic:WH.o}),...titikH(x+40,y,'orang')]:[]),
      ...(s.mulai?[oTulis(x+(dua?lg:0),y-146,lg,52,`${s.mulai} - ${s.selesai}`,{s:38,c:WH.t,satu:true}),oTulis(x+(dua?lg:0),y-94,lg,34,s.lama,{s:23,b:false,c:WH.a,satu:true}),...titikH(x+(dua?lg:0)+40,y,'jam')]:[])]};
    if(!adaKanan(s))return [...bg,alur('M-20 650H1120C1262 650 1262 560 1262 470V84'),...kepalaH(s,L),...infoLuas(s,W)];
    if(s.poin){
      const sf=susunFoto(s.fotos,600,390,16),x0=s.fotos.length?40+sf.w+56:60,n=s.poin.length,lg=1120/n;
      return [...bg,alur(s.n||s.mulai?`M-20 570H1130C1262 570 1262 250 1130 250H${n1(x0+40)}`:'M-20 570H1300'),...kepalaH(s,L),...fotoKulit(W,s.fotos,sf,40,104,sf.w,390),...atas(x0,250,1170-x0),
        ...s.poin.flatMap((p,i)=>{const x=40+lg*(i+0.5);return [...titikH(x,570,i+1,WH.b),oTulis(x-lg/2+10,610,lg-20,102,p,{s:n<3?30:24,c:WH.i,al:'center',va:'top',r:1.16})]})];
    }
    const ada=s.fotos.length,sf=susunFoto(s.fotos,s.apd&&s.apd.length>5?420:480,s.rinci?512:560,16),xs=ada?Math.max(430,40+sf.w+60):s.rinci?430:70,wk=1180-xs;
    const baris=[s.apd&&'apd',s.bahaya&&'bahaya'].filter(Boolean),ys=baris.length>1?[250,415,590]:[290,s.apd?480:500],xl=xs+110;
    let d=`M${n1(xs+50)} ${ys[0]}H1150`;
    d+=`C1262 ${ys[0]} 1262 ${ys[1]} 1150 ${ys[1]}`;
    d+=baris.length>1?`H${n1(xl)}C${n1(xl-112)} ${ys[1]} ${n1(xl-112)} ${ys[2]} ${n1(xl)} ${ys[2]}H1300`:`H${ada||s.rinci?n1(xs):-20}`;
    const isi=baris.flatMap((b,i)=>{
      const y=ys[i+1];
      if(b==='apd'){const n=s.apd.length,x0=xs+(baris.length>1?60:0),lg=(1190-x0)/n,dt=Math.min(60,lg-20),fz=Math.min(...s.apd.map(k=>muatTeks(NAMA_APD[k],lg-4,[19,18,17,16,15,14,13],46,{b:true,r:1.12,kata:true}).fz));
        return s.apd.flatMap((k,j)=>{const x=x0+lg*(j+0.5);return [...titikH(x,y,k,WH.t,dt),oTulis(x-lg/2+2,y+dt/2+8,lg-4,46,NAMA_APD[k],{s:[fz],c:WH.i,al:'center',va:'top',r:1.12})]})}
      const n=s.bahaya.length,x0=xs+(baris.length>1?40:0),lg=(1250-x0)/n;
      return s.bahaya.flatMap((v,j)=>{const x=x0+lg*(j+0.5);return [...titikH(x,y,v.a?'awas':'aman',WH.b,56),
        ...(v.a&&v.b?[oTulis(x-lg/2+8,y-92,lg-16,54,v.a,{s:23,c:WH.i,al:'center',r:1.08}),oTulis(x-lg/2+8,y+38,lg-16,86,v.b,{s:21,b:false,c:WH.i,al:'center',va:'top',r:1.14})]
          :[oTulis(x-lg/2+8,y+38,lg-16,86,v.a||v.b,{s:23,c:WH.i,al:'center',va:'top'})])]});
    });
    return [...bg,alur(d),...kepalaH(s,L),...fotoKulit(W,s.fotos,sf,40,106,ada?sf.w:0,s.rinci?512:570),...atas(xs+10,ys[0],wk-20),...isi,
      ...(s.rinci?(ada?blokKaki(s.rinci,44,636,Math.max(400,sf.w),72,W.kaki):blokKaki(s.rinci,56,260,330,240,{...W.kaki,tegak:true})):[])];
  },
  lembar:(s,L)=>[oKotak(0,0,SW,SH,'#FFFFFF'),oJalur(jalurSudut(470,84,810,640,[220,0,0,0]),WH.l),alur('M-20 600H230C440 600 360 300 560 300H760'),...kepalaH(s,L),oTulis(56,124,390,80,s.judul,{s:60,c:WH.t,satu:true}),...hadirTeks(s,54,214,300,{c:WH.b,cs:WH.i,h:130,s:120}),...titikH(150,600,'orang'),...lembarUmum(s,{x:490,w:760})],
  tutup:(s,L)=>[oKotak(0,0,SW,SH,WH.t),alur('M-20 620H700C980 620 840 310 1060 310C1200 310 1200 490 1080 490H1010'),oBulat(966,454,72,WH.o),...akhirSlide(s,L,{garis:'#B58CC5',cs:'#EBD9F1',w:700,yj:318,ys:450,hs:110})]
};

/* ===== GAYA I: Sarang Lebah ===== */
const WI={t:'#1C2E3D',s:'#0A7E9C',bg:'#E9EFF3',k:'#F5A524',a:'#50626F',g:'#26404F'};
const kepalaI=(s,L)=>kepalaSlide(s,L,84,WI.t);
const heksPas=(x,y,w,h,f)=>{const q=Math.min(w,h/0.866,270);return f(x+(w-q)/2,y+(h-q*0.866)/2,q,q*0.866)};
const kulitI={
  bulat:true,  area:{x:32,y:106,w:1212,h:590},tk:WI.t,tj:WI.t,rFoto:14,shFoto:true,sisi:212,bawah:180,kiri:572,gKolom:40,
  angka:(s,x,y,w,h)=>heksPas(x,y,w,h,(a,b,q,hq)=>[heks(a,b,q,WI.s),...blokAngka(s,a+q*0.19,b+hq*0.1,q*0.62,hq*0.8,{c:'#FFFFFF',tc:'#FFFFFF',ic:WI.k,al:'center'})]),
  waktu:(s,x,y,w,h)=>heksPas(x,y,w,h,(a,b,q,hq)=>[heks(a,b,q,WI.t),oIkon('jam',a+q/2-q*0.08,b+hq*0.12,q*0.16,WI.k),oTulis(a+q*0.1,b+hq*0.38,q*0.8,hq*0.2,`${s.mulai} - ${s.selesai}`,{s:q*0.125,c:'#FFFFFF',al:'center',satu:true}),
    oTulis(a+q*0.16,b+hq*0.6,q*0.68,hq*0.16,s.lama,{s:Math.max(16,q*0.085),b:false,c:'#C5D5DE',al:'center',satu:true})]),
  poin:(t,i,x,y,w,h)=>{const q=Math.min(134,h/0.866),g=i%2?72:0;return [heks(x+g,y+(h-q*0.866)/2,q,i%2?WI.s:WI.t),oTulis(x+g,y,q,h,String(i+1),{s:q*0.34,c:'#FFFFFF',al:'center'}),oTulis(x+g+q+20,y,w-q-g-20,h,t,{s:29,c:WI.t})]},
  hPoin:130,gPoin:14,
  bahaya(b,x,y,w,h){
    const wa=w*0.46,p=Math.min(34,h*0.45);
    if(!b.a||!b.b)return [oPoli([[x,y],[x+w-p,y],[x+w,y+h/2],[x+w-p,y+h],[x,y+h],[x+p,y+h/2]],WI.t),oIkon(b.a?'awas':'aman',x+p+16,y+h/2-15,30,WI.k),oTulis(x+p+58,y+3,w-2*p-70,h-6,b.a||b.b,{s:22,c:'#FFFFFF'})];
    return [oPoli([[x,y],[x+wa-p,y],[x+wa,y+h/2],[x+wa-p,y+h],[x,y+h],[x+p,y+h/2]],WI.t),oPoli([[x+wa-p+12,y],[x+w,y],[x+w-p*0.8,y+h],[x+wa-p+12,y+h],[x+wa+12,y+h/2]],'#FFFFFF'),
      oIkon('awas',x+p+10,y+h/2-15,30,WI.k),oTulis(x+p+48,y+3,wa-2*p-46,h-6,b.a,{s:21,c:'#FFFFFF',r:1.08}),oIkon('aman',x+wa+24,y+h/2-15,30,WI.s),oTulis(x+wa+62,y+3,w-wa-p-74,h-6,b.b,{s:21,c:WI.t,r:1.08})];
  },
  apd:{alas:(cx,y,d)=>heks(cx-d*0.58,y,d*1.16,WI.t),c:'#FFFFFF',tc:WI.t,maks:80},
  kaki:{ic:WI.s,lc:WI.a,tc:WI.t},
  duoJudul:(x,y,w,t,i)=>[heks(x,y-4,74,i?WI.s:WI.t),oIkon(i?'aman':'awas',x+21,y+12,32,i?'#FFFFFF':WI.k),oTulis(x+90,y,400,58,t,{s:36,c:WI.t,satu:true})]
};
const gayaI={
  sampul(s,L){
    const p=arahSampul(s,596,660,360,500),t=p.tegak,ar=s.foto?s.foto.w/s.foto.h:4/3,w=p.w,h=t?596:Math.max(400,Math.min(510,w/ar)),x=1250-w,y=t?104:104+(596-h)/2.6;
    const pts=(t?[[.5,0],[1,.12],[1,.9],[.5,1],[0,.9],[0,.12]]:[[.13,0],[.87,0],[1,.5],[.87,1],[.13,1],[0,.5]]).map(([a,b])=>`${n1(x+a*w)} ${n1(y+b*h)}`),q=t?170:190,xh=x-q*(t?0.62:0.3),yh=y+h-q*(t?1.05:0.8);
    return [oKotak(0,0,SW,SH,WI.t),heks(900,-40,460,WI.g),heks(460,540,300,WI.g),...fotoBentuk(s,x,y,w,h,`M${pts.join('L')}Z`,WI.s,'#FFFFFF'),...(s.foto?[heks(xh,yh,q,WI.s),oIkon(IKON_JENIS[s.jenis],xh+q*0.28,yh+q*0.866/2-q*0.22,q*0.44,'#FFFFFF',1.5)]:[]),heks(xh-q*0.42,yh-q*0.34,q*0.5,WI.k),...kepalaI(s,L),
      oKotak(56,128,72,8,WI.k),judulSampul(s,54,150,x-(t?130:74),190,'#FFFFFF',{s:62}),
      ...barisInfo(s.baris,56,376,Math.max(330,xh-q*0.42-70),300,{alas:(a,b)=>heks(a-5,b-1,60,WI.s),ic:'#FFFFFF',lc:'#A9C0CC',tc:'#FFFFFF'})];
  },
  isi(s,L){
    const t=letakIsi(s,{x:40,y:108,w:1200,h:588},{min:380,maks:600,lebarKet:760,hMin:130,padKet:44,hKosong:104}),f=fotoKulit(kulitI,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel,bg=[oKotak(0,0,SW,SH,WI.bg),heks(-150,250,640,'#D6E1E8'),...kepalaI(s,L)];
    if(t.samping){
      const k=muatTeks(s.ket,P.w-40,tangga(32).filter(f=>f>=17),320,{r:1.34,kata:true}),q=270,hq=q*0.866,tot=hq+(k.baris.length?k.h+34:0),y0=P.y+(P.h-tot)/2;
      return [...bg,heks(P.x,y0,q,WI.s),heks(P.x+q*0.8,y0+hq*0.56,q*0.42,WI.k),oIkon(IKON_TAHAP[s.aktif]||'gedung',P.x+q*0.8+q*0.12,y0+hq*0.56+q*0.1,q*0.17,WI.t),oTulis(P.x+q*0.12,y0+hq*0.2,q*0.76,hq*0.6,s.judul,{s:44,c:'#FFFFFF',al:'center'}),
        ...(k.baris.length?[oKotak(P.x,y0+hq+34,6,k.h,WI.s),oTeks(P.x+26,y0+hq+34,P.w-40,k.h,k,{c:WI.t})]:[]),...f];
    }
    const {x,y,w,h}=P,p=Math.min(46,h*0.4),wa=t.ada?360:460;
    return [...bg,...f,...(t.ada?[oPoli([[x+wa-p+14,y],[x+w,y],[x+w,y+h],[x+wa-p+14,y+h],[x+wa+14,y+h/2]],'#FFFFFF'),oTulis(x+wa+40,y+8,w-wa-64,h-16,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:WI.t,r:1.3})]:[]),
      oPoli([[x,y],[x+wa-p,y],[x+wa,y+h/2],[x+wa-p,y+h],[x,y+h],[x+p,y+h/2]],WI.s),oTulis(x+p+14,y,wa-2*p-20,h,s.judul,{s:42,c:'#FFFFFF',satu:true})];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,WI.bg),heks(-150,250,640,'#D6E1E8'),heks(800,250,640,'#D6E1E8'),...kepalaI(s,L),...duoUmum(s,kulitI)],
  info:(s,L)=>[oKotak(0,0,SW,SH,WI.bg),heks(-150,250,640,'#D6E1E8'),...kepalaI(s,L),...infoUmum(s,kulitI)],
  lembar:(s,L)=>[oKotak(0,0,SW,SH,WI.bg),heks(503,48,820,'#D9E3E9'),...kepalaI(s,L),oTulis(56,s.hadir?116:300,390,80,s.judul,{s:60,c:WI.t,satu:true}),
    ...(s.hadir?[heks(48,220,360,WI.s),...hadirTeks(s,78,284,300,{c:'#FFFFFF',cs:'#FFFFFF',al:'center',h:126}),heks(316,470,150,WI.k),oIkon('orang',359,503,64,WI.t)]:[oKotak(58,390,72,8,WI.k)]),...lembarUmum(s,{x:480,w:770})],
  tutup:(s,L)=>[oKotak(0,0,SW,SH,WI.t),heks(820,330,440,WI.g),heks(700,560,220,WI.s),heks(1110,560,220,WI.k),...akhirSlide(s,L,{garis:'#6F8A99',cs:'#C5D5DE',w:720,hs:90})]
};
const IKON_TAHAP=['awas','kanan','aman'];

/* ===== GAYA J: Lengkung ===== */
const WJ={m:'#6A1B2D',p:'#F5EDE2',e:'#9A6233',i:'#2D1B1B',a:'#6E5A52',k:'#E7B98F'};
const kepalaJ=(s,L)=>kepalaSlide(s,L,84,WJ.m,{serif:true});
const kulitJ={
  area:{x:48,y:108,w:1184,h:584},tk:WJ.m,tj:WJ.m,serif:true,rFoto:10,shFoto:true,
  angka:(s,x,y,w,h)=>blokAngka(s,x,y,w,h,{c:WJ.m,tc:WJ.i,ic:WJ.e}),
  waktu:(s,x,y,w,h)=>blokWaktu(s,x,y,w,h,{c:WJ.m,tc:WJ.i,lc:WJ.a}),
  apd:{alas:(cx,y,d)=>gapura(cx-d/2,y,d,d,'#FFFFFF'),c:WJ.m,tc:WJ.i},
  kaki:{ic:WJ.e,lc:WJ.a,tc:WJ.i},
  duoJudul:(x,y,w,t,i)=>[gapura(x+8,y-4,56,66,i?WJ.e:WJ.m),oIkon(i?'aman':'awas',x+22,y+18,28,'#FFFFFF'),oTulis(x+82,y,400,62,t,{s:40,b:false,c:WJ.m,serif:true,satu:true})]
};
const gayaJ={
  sampul(s,L){
    const p=arahSampul(s,586,616,350,470),t=p.tegak,ar=s.foto?s.foto.w/s.foto.h:4/3,w=p.w,h=t?586:Math.max(430,Math.min(556,w/ar+70)),x=1222-w,y=SH-h,r=t?w/2:170;
    return [oKotak(0,0,SW,SH,WJ.p),gapura(x-22,y-22,w+44,h+22,WJ.m,r+22),...fotoBentuk(s,x,y,w,h,jalurGapura(x,y,w,h,r),WJ.e,WJ.p),...kepalaJ(s,L),
      judulSampul(s,56,134,x-110,196,WJ.m,{s:64,serif:true}),oKotak(58,346,90,3,WJ.e),
      ...barisInfo(s.baris,56,390,x-120,300,{alas:(a,b)=>gapura(a,b,50,52,WJ.m),ic:'#FFFFFF',lc:WJ.a,tc:WJ.i})];
  },
  isi(s,L){
    const t=letakIsi(s,{x:40,y:108,w:1200,h:588},{min:390,maks:500,lebarKet:800,hMin:130,padKet:40,hKosong:110}),f=fotoKulit(kulitJ,s.fotos,t.sf,t.foto.x,t.foto.y,t.foto.w,t.foto.h),P=t.panel,bg=[oKotak(0,0,SW,SH,WJ.p)];
    if(t.samping){
      const r=P.w/2,y0=P.y+r*0.5,q=tumpukKet(s,P.x+44,y0,P.w-84,SH-24-y0,{cj:'#FFFFFF',ck:'#FFFFFF',garis:WJ.k,serif:true,sj:56,sk:30,py:0.35});
      return [...bg,gapura(P.x,P.y,P.w,SH-P.y,WJ.m),...kepalaJ(s,L),...q.objek,...f];
    }
    const wa=340;
    return [...bg,gapura(P.x,P.y-16,wa,SH-P.y+16,WJ.m,70),...kepalaJ(s,L),...f,oTulis(P.x+24,P.y,wa-44,P.h,s.judul,{s:46,b:false,c:'#FFFFFF',serif:true,al:'center',satu:true}),
      ...(t.ada?[oTulis(P.x+wa+36,P.y,P.w-wa-50,P.h,s.ket,{s:tangga(26).filter(f=>f>=17),b:false,c:WJ.i,r:1.3})]:[])];
  },
  duo:(s,L)=>[oKotak(0,0,SW,SH,WJ.p),oKotak(639,112,2,580,'#DCCDBB'),...kepalaJ(s,L),...duoUmum(s,kulitJ)],
  info(s,L){
    const bg=[oKotak(0,0,SW,SH,WJ.p),...kepalaJ(s,L)],W=kulitJ;
    if(!adaKanan(s))return [...bg,...infoLuas(s,W)];
    /* Kiri: gapura berisi angka dan foto. Kanan: waktu, lalu isi. */
    const f=s.fotos.length,wg=f?(s.poin?552:490):0,kiri=[];
    if(f){
      const x=s.poin?24:40,yf=s.n?250:176,sf=susunFoto(s.fotos,wg-48,SH-28-yf,14);
      kiri.push(gapura(x,104,wg,620,WJ.m,s.n?wg/2:Math.min(wg/2,170)),...(s.n?blokAngka(s,x+wg*0.25,138,wg*0.5,100,{c:'#FFFFFF',tc:'#FFFFFF',ic:WJ.k,al:'center'}):[]),...fotoKulit(W,s.fotos,sf,x+24,yf,wg-48,SH-28-yf));
    }
    const x=f?(s.poin?620:590):60,w=1240-x,adaR=!!s.rinci;
    const B=[{h:110,f:(y,h)=>{
      const n=[!f&&s.n&&((a,b,c,d)=>W.angka(s,a,b,c,d)),s.mulai&&((a,b,c,d)=>W.waktu(s,a,b,c,d)),adaR&&((a,b,c,d)=>blokKaki(s.rinci,a,b,c,d,{...W.kaki,tegak:s.rinci.length>1}))].filter(Boolean),lg=(w-40*(n.length-1))/Math.max(1,n.length);
      return n.flatMap((g,i)=>g(x+i*(lg+40),y,lg,h))}}];
    if(s.rinci&&s.rinci.length>1)B[0].h=124;
    if(!s.mulai&&!adaR&&(f||!s.n))B.pop();
    if(s.poin){
      const n=s.poin.length,hp=Math.min(116,(584-126)/n);
      B.push({h:hp*n,f:y=>s.poin.flatMap((p,i)=>{const Y=y+i*hp,d=Math.min(88,hp-16);return [gapura(x,Y+(hp-d)/2,76,d,i%2?WJ.e:WJ.m),oTulis(x,Y+(hp-d)/2+6,76,d-6,String(i+1),{s:38,c:'#FFFFFF',al:'center'}),oTulis(x+104,Y+3,w-104,hp-6,p,{s:30,b:false,c:WJ.i,serif:true}),...(i<n-1?[oKotak(x+104,Y+hp-1,w-104,2,'#DCCDBB')]:[])]})});
    }
    if(s.bahaya){
      const n=s.bahaya.length,lg=Math.min(300,(w-14*(n-1))/n),hb=n>2?222:210;
      B.push({h:hb+42,f:y=>[...judulKecil(W,'Bahaya dan pencegahan',x,y,w),...s.bahaya.flatMap((b,i)=>{const X=x+i*(lg+14),Y=y+42,r=Math.min(lg/2,100),dua=b.a&&b.b;return [gapura(X,Y,lg,hb,'#FFFFFF',r),oIkon(b.a?'awas':'aman',X+lg/2-18,Y+12,36,WJ.e),
        oTulis(X+12,Y+54,lg-24,dua?58:150,b.a||b.b,{s:22,c:WJ.m,al:'center',r:1.1}),...(dua?[oKotak(X+lg/2-20,Y+117,40,2,WJ.e),oTulis(X+10,Y+123,lg-20,hb-130,b.b,{s:20,b:false,c:WJ.i,al:'center',r:1.14})]:[])]})]});
    }
    if(s.apd)B.push({h:s.bahaya?166:200,f:(y,h)=>[...judulKecil(W,'Alat pelindung diri',x,y,w),...blokApd(s.apd,x-8,y+40,w+10,h-40,W.apd)]});
    const tot=B.reduce((t,b)=>t+b.h,0),g=Math.min(50,Math.max(4,(592-tot)/Math.max(1,B.length-1)));
    let y=104+(592-tot-g*(B.length-1))/2;
    return [...bg,...kiri,...B.flatMap(b=>{const o=b.f(y,b.h);y+=b.h+g;return o})];
  },
  lembar:(s,L)=>{const tegak=s.fotos[0].w<s.fotos[0].h;return [oKotak(0,0,SW,SH,WJ.m),...(tegak?[gapura(600,96,600,640,WJ.p)]:[]),...kepalaJ(s,L),oTulis(56,s.hadir?176:300,390,90,s.judul,{s:64,b:false,c:'#FFFFFF',serif:true,satu:true}),oKotak(58,s.hadir?276:400,90,3,WJ.k),...hadirTeks(s,54,300,340,{c:WJ.k,cs:'#FFFFFF',h:140,s:120}),...(tegak?lembarUmum(s,{x:620,w:560,y:150,h:554}):lembarUmum(s))]},
  tutup:(s,L)=>[oKotak(0,0,SW,SH,WJ.m),gapura(800,300,420,440,'#7D2B3D'),gapura(860,380,300,360,'#93404F'),gapura(920,460,180,280,WJ.k),...akhirSlide(s,L,{garis:'#C79A78',cs:'#F0DDCB',serif:true,w:700})]
};

/* ===== Daftar gaya: satu-satunya tempat mendaftarkan gaya. mini = gambar kecil pemilih (tanpa logo apa pun) ===== */
const mini=isi=>`<svg viewBox="0 0 96 54" aria-hidden="true" focusable="false">${isi}</svg>`;
const GAYA=[
  {id:'A',nama:'Garis Miring',tata:gayaA,mini:mini('<rect width="96" height="54" fill="#B9C6D6"/><path d="M60 54l14-22 22 22z" fill="#8FA2B8"/><path d="M0 0h57L40 54H0z" fill="#0B2E63"/><path d="M59 0h5L47 54h-5z" fill="#D7263D"/><path d="M66 0h5L54 54h-5z" fill="#8DB92E"/><path d="M6 17h24M6 25h30M6 33h20" stroke="#fff" stroke-width="4"/>')},
  {id:'B',nama:'Layar Gelap',tata:gayaB,mini:mini('<rect width="96" height="54" fill="#12161B"/><path d="M52 0h44v54H52z" fill="#39434D"/><path d="M62 54l16-26 18 26z" fill="#5A6672"/><path d="M6 12h12" stroke="#F26B1D" stroke-width="3"/><path d="M6 22h38M6 31h26" stroke="#fff" stroke-width="5"/><path d="M6 45h46" stroke="#69727B"/>')},
  {id:'C',nama:'Laporan Tahunan',tata:gayaC,mini:mini('<rect width="96" height="54" fill="#F4EFE5"/><path d="M46 0h50v54H46z" fill="#B7B9A8"/><path d="M60 54l16-24 20 24z" fill="#8E9482"/><path d="M30 33h26v21H30z" fill="#0F3D33"/><path d="M6 13h22M6 21h26" stroke="#0F3D33" stroke-width="3.4"/><path d="M6 40h16" stroke="#A0602A" stroke-width="1.6"/>')},
  {id:'D',nama:'Gelombang',tata:gayaD,mini:mini('<rect width="96" height="54" fill="#A9BDB9"/><path d="M66 54l14-20 16 20z" fill="#7F9894"/><path d="M0 0h66C54 18 72 36 60 54H0z" fill="#8FD3CC"/><path d="M0 0h59C47 18 65 36 53 54H0z" fill="#07474F"/><path d="M7 13h28M7 22h20" stroke="#fff" stroke-width="4.500"/><circle cx="9.500" cy="38" r="3.500" fill="#FF7A59"/><path d="M17 38h18" stroke="#fff" stroke-width="2.500"/>')},
  {id:'E',nama:'Lingkaran',tata:gayaE,mini:mini('<rect width="96" height="54" fill="#FFF5EE"/><circle cx="74" cy="34" r="29" fill="#FFD3BF"/><rect x="50" y="8" width="42" height="36" rx="16" fill="#B9A79C"/><circle cx="51" cy="41" r="8" fill="#D93A25"/><path d="M6 13h30M6 22h22" stroke="#2B1613" stroke-width="4.500"/><circle cx="8.500" cy="38" r="3.500" fill="#D93A25"/><path d="M16 38h16" stroke="#4A130C" stroke-width="2.500"/>')},
  {id:'F',nama:'Kartu Melayang',tata:gayaF,mini:mini('<rect width="96" height="54" fill="#5B6C84"/><rect x="4" y="4" width="88" height="8" rx="3" fill="#fff"/><rect x="54" y="16" width="36" height="33" rx="4" fill="#fff"/><rect x="56" y="18" width="32" height="29" rx="3" fill="#A9B8CC"/><rect x="6" y="20" width="52" height="27" rx="5" fill="#fff"/><path d="M11 28h32" stroke="#10233F" stroke-width="4"/><rect x="11" y="35" width="7" height="7" rx="2" fill="#1557D6"/><path d="M22 38.500h20" stroke="#57677D" stroke-width="2.500"/>')},
  {id:'G',nama:'Balon Bicara',tata:gayaG,mini:mini('<rect width="96" height="54" fill="#FFC928"/><path d="M62 0h34v54H62c6-18 6-36 0-54z" fill="#9A9484"/><path d="M10 7h42a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H20l-11 7 2-7h-1a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5z" fill="#17181A"/><path d="M11 15h38M11 22h24" stroke="#FFC928" stroke-width="4"/><circle cx="9" cy="44" r="3.500" fill="#17181A"/><path d="M16 44h24" stroke="#17181A" stroke-width="2.500"/>')},
  {id:'H',nama:'Alur',tata:gayaH,mini:mini('<rect width="96" height="54" fill="#fff"/><path d="M46 18a12 12 0 0 1 12-12h22a4 4 0 0 1 4 4v20a12 12 0 0 1-12 12H50a4 4 0 0 1-4-4z" fill="#B7A5BF"/><path d="M0 46h30c8 0 8 3 16 3h34c12 0 10-10 10-18V14" fill="none" stroke="#F2874B" stroke-width="3.500"/><circle cx="90" cy="12" r="3.500" fill="#4B1D5E"/><path d="M6 12h32M6 21h22" stroke="#4B1D5E" stroke-width="4.500"/><path d="M6 33h20" stroke="#6C5675" stroke-width="2.500"/>')},
  {id:'I',nama:'Sarang Lebah',tata:gayaI,mini:mini('<rect width="96" height="54" fill="#1C2E3D"/><path d="M53 7h31l9 20-9 20H53l-9-20z" fill="#93A7B3"/><path d="M39 33h12l6 9-6 9H39l-6-9z" fill="#0A7E9C"/><path d="M33 27h6l3 5-3 5h-6l-3-5z" fill="#F5A524"/><path d="M6 6h8" stroke="#F5A524" stroke-width="2"/><path d="M6 14h32M6 22h22" stroke="#fff" stroke-width="4.500"/><path d="M6 40h18" stroke="#A9C0CC" stroke-width="2.500"/>')},
  {id:'J',nama:'Lengkung',tata:gayaJ,mini:mini('<rect width="96" height="54" fill="#F5EDE2"/><path d="M52 54V27a19 19 0 0 1 38 0v27z" fill="#6A1B2D"/><path d="M55 54V27a16 16 0 0 1 32 0v27z" fill="#BFA79A"/><path d="M7 13h34M7 22h24" stroke="#6A1B2D" stroke-width="4"/><path d="M7 30h10" stroke="#9A6233" stroke-width="1.600"/><path d="M7 40h22" stroke="#2D1B1B" stroke-width="2.500"/>')}
];
const gayaDari=id=>GAYA.find(g=>g.id===id)||GAYA[0];

/* ===== Pembantu gambar kanvas & ikon Beregu ===== */
function rrPath(ctx,x,y,w,h,r){
  const rad=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rad,y);
  ctx.arcTo(x+w,y,x+w,y+h,rad);
  ctx.arcTo(x+w,y+h,x,y+h,rad);
  ctx.arcTo(x,y+h,x,y,rad);
  ctx.arcTo(x,y,x+w,y,rad);
  ctx.closePath();
}

function gambarIkonBeregu(ctx,x,y,size){
  ctx.save();
  ctx.translate(x,y);
  const k=size/512;
  ctx.scale(k,k);
  rrPath(ctx,0,0,512,512,112);
  ctx.fillStyle='#0E2A47';
  ctx.fill();
  ctx.beginPath();ctx.arc(256,256,132,0,Math.PI*2);ctx.strokeStyle='#4C6A8A';ctx.lineWidth=14;ctx.stroke();
  const dot=(cx,cy,r,c)=>{ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()};
  dot(163,163,58,'#FFB238');
  dot(349,163,28,'#2EC4B6');
  dot(349,349,28,'#FF6B4A');
  dot(163,349,28,'#F2EBD3');
  ctx.restore();
}

function gambarFotoKeBox(ctx,imgObj,{x,y,w,h,crop}){
  if(!imgObj)return;
  const {src,w:iw,h:ih}=imgObj;
  let sx=0,sy=0,sw=iw,sh=ih;
  if(crop){
    const rImg=iw/ih,rBox=w/h;
    if(rImg>rBox){sw=ih*rBox;sx=(iw-sw)/2}
    else{sh=iw/rBox;sy=(ih-sh)/2}
  }
  ctx.drawImage(src,sx,sy,sw,sh,x,y,w,h);
}

/* Gambar ke kanvas sementara, ambil data URL, lalu lepaskan memorinya */
function keDataUrl(w,h,lukis,png,kualitas=0.86){
  const cv=document.createElement('canvas');
  cv.width=Math.max(2,Math.round(w));cv.height=Math.max(2,Math.round(h));
  const ctx=cv.getContext('2d');
  ctx.imageSmoothingQuality='high';
  lukis(ctx,cv.width,cv.height);
  const url=png?cv.toDataURL('image/png'):cv.toDataURL('image/jpeg',kualitas);
  cv.width=cv.height=0;
  return url;
}

/* ===== Objek slide ke kanvas (PDF & pratinjau) ===== */
/* Jalur M L H V C Q Z bertitik mutlak menjadi daftar titik; Q dijadikan C supaya sama di PPTX */
function uraiJalur(d){
  const out=[];let x=0,y=0,x0=0,y0=0;
  for(const [,c,isi] of d.matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/g)){
    const a=(isi.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number),n={M:2,L:2,H:1,V:1,C:6,Q:4,Z:0}[c];
    if(c==='Z'){out.push({z:true});x=x0;y=y0;continue}
    for(let i=0;i<a.length;i+=n){
      const p=a.slice(i,i+n);
      if(c==='H')x=p[0];else if(c==='V')y=p[0];else if(c==='M'||c==='L'){[x,y]=p}
      else{
        const k=c==='C'?p:[x+(p[0]-x)*2/3,y+(p[1]-y)*2/3,p[2]+(p[0]-p[2])*2/3,p[3]+(p[1]-p[3])*2/3,p[2],p[3]];
        out.push({x:k[4],y:k[5],k:k.slice(0,4),dari:[x,y]});x=k[4];y=k[5];continue;
      }
      if(c==='M'&&!i){x0=x;y0=y;out.push({x,y,m:true})}else out.push({x,y});
    }
  }
  return out;
}
function batasJalur(T){
  const X=[],Y=[];
  T.forEach(p=>{
    if(p.z)return;
    X.push(p.x);Y.push(p.y);
    if(p.k)for(let t=0.05;t<1;t+=0.05){
      const u=1-t,f=(a,b,c,d)=>u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
      X.push(f(p.dari[0],p.k[0],p.k[2],p.x));Y.push(f(p.dari[1],p.k[1],p.k[3],p.y));
    }
  });
  const x=Math.min(...X),y=Math.min(...Y);
  return {x,y,w:Math.max(...X)-x,h:Math.max(...Y)-y};
}
const BAYANG={geser:8,kabur:22,a:0.26};
function gambarSlideKanvas(adegan,ambil,scale=1.5){
  const cv=document.createElement('canvas');
  cv.width=Math.round(SW*scale);
  cv.height=Math.round(SH*scale);
  const ctx=cv.getContext('2d');
  ctx.scale(scale,scale);
  ctx.imageSmoothingQuality='high';
  ctx.textBaseline='alphabetic';
  ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,SW,SH);
  const bayang=()=>{ctx.shadowColor=`rgba(10,20,35,${BAYANG.a})`;ctx.shadowBlur=BAYANG.kabur*scale;ctx.shadowOffsetY=BAYANG.geser*scale};
  for(const o of adegan){
    ctx.save();
    if(o.t==='kotak'){
      if(o.sh)bayang();
      if(o.a!=null)ctx.globalAlpha=o.a;
      ctx.fillStyle=o.c;
      if(o.r){rrPath(ctx,o.x,o.y,o.w,o.h,o.r);ctx.fill()}else ctx.fillRect(o.x,o.y,o.w,o.h);
    }
    else if(o.t==='poli'){
      ctx.beginPath();
      o.pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.closePath();ctx.fillStyle=o.c;ctx.fill();
    }
    else if(o.t==='jalur'){
      const p=new Path2D(o.d);
      if(o.garis){ctx.strokeStyle=o.c;ctx.lineWidth=o.garis;ctx.lineJoin='round';ctx.stroke(p)}
      else{ctx.fillStyle=o.c;ctx.fill(p)}
    }
    else if(o.t==='gambar'){ctx.translate(o.x,o.y);o.lukis(ctx)}
    else if(o.t==='foto'){
      if(o.sh){ctx.save();bayang();ctx.fillStyle='#FFFFFF';rrPath(ctx,o.x+1,o.y+1,o.w-2,o.h-2,o.r||0.01);ctx.fill();ctx.restore()}
      if(o.bentuk)ctx.clip(new Path2D(o.bentuk));
      else if(o.r){rrPath(ctx,o.x,o.y,o.w,o.h,o.r);ctx.clip()}
      gambarFotoKeBox(ctx,ambil(o.foto),o);
    }
    else if(o.t==='logo')ctx.drawImage(o.logo.src,o.x,o.y,o.w,o.h);
    else if(o.t==='ikon')gambarIkonBeregu(ctx,o.x,o.y,o.w);
    else if(o.t==='latar'){
      ctx.beginPath();ctx.rect(o.x,o.y,o.w,o.h);ctx.clip();
      o.lukis(ctx,o.foto?ambil(o.foto):null);
    }
    else if(o.t==='teks'){
      const {fz,lh,baris,h}=o.m;
      const y0=o.va==='middle'?o.y+(o.h-h)/2:o.y;
      const naik=(lh-fz*1.13)/2+fz*0.91;
      const x=o.al==='right'?o.x+o.w:o.al==='center'?o.x+o.w/2:o.x;
      ctx.textAlign=o.al||'left';
      if('letterSpacing' in ctx)ctx.letterSpacing=`${o.ls||0}px`;
      ctx.fillStyle=o.c;
      baris.forEach((b,i)=>{
        ctx.font=hurufCss(fz,b.b||o.b,o.serif);
        ctx.fillText(b.t,x,y0+i*lh+naik);
      });
    }
    ctx.restore();
  }
  return cv;
}

/* ===== Objek slide ke PPTX: teks tetap teks, foto tetap foto, bidang tetap bidang ===== */
const blobKeDataUrl=blob=>new Promise((ok,fail)=>{
  const r=new FileReader();
  r.onload=()=>ok(r.result);
  r.onerror=()=>fail(new Error('Foto tidak terbaca.'));
  r.readAsDataURL(blob);
});
async function tambahSlidePptx(pptx,adegan,ambil,simpanan){
  const sl=pptx.addSlide();
  const px=v=>v/DPI,hex=c=>c.slice(1);
  const bayang=()=>({type:'outer',blur:BAYANG.kabur*0.75,offset:BAYANG.geser*0.75,angle:90,color:'0A1423',opacity:BAYANG.a});
  const sekali=(kunci,buat)=>{let d=simpanan.get(kunci);if(!d){d=buat();simpanan.set(kunci,d)}return d};
  for(const o of adegan){
    const kotak={x:px(o.x),y:px(o.y),w:px(o.w),h:px(o.h)};
    if(o.t==='kotak'){
      const r=Math.min(o.r||0,o.w/2,o.h/2),bola=r>0&&Math.abs(o.w-o.h)<0.5&&r>=o.w/2-0.5;
      sl.addShape(bola?'ellipse':r?'roundRect':'rect',{...kotak,...(r&&!bola?{rectRadius:px(r)}:{}),
        fill:{color:hex(o.c),...(o.a!=null?{transparency:Math.round((1-o.a)*100)}:{})},line:{type:'none'},...(o.sh?{shadow:bayang()}:{})});
    }
    else if(o.t==='poli'){
      const xs=o.pts.map(p=>p[0]),ys=o.pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
      sl.addShape('custGeom',{
        x:px(x),y:px(y),w:px(Math.max(...xs)-x),h:px(Math.max(...ys)-y),
        fill:{color:hex(o.c)},line:{type:'none'},
        points:[...o.pts.map((p,i)=>({x:px(p[0]-x),y:px(p[1]-y),...(i?{}:{moveTo:true})})),{close:true}]
      });
    }
    else if(o.t==='jalur'){
      const T=uraiJalur(o.d),b=batasJalur(T),X=v=>px(v-b.x),Y=v=>px(v-b.y);
      sl.addShape('custGeom',{
        x:px(b.x),y:px(b.y),w:px(Math.max(1,b.w)),h:px(Math.max(1,b.h)),
        ...(o.garis?{line:{color:hex(o.c),width:o.garis*0.75}}:{fill:{color:hex(o.c)},line:{type:'none'}}),
        points:T.map(p=>p.z?{close:true}:p.k?{x:X(p.x),y:Y(p.y),curve:{type:'cubic',x1:X(p.k[0]),y1:Y(p.k[1]),x2:X(p.k[2]),y2:Y(p.k[3])}}:{x:X(p.x),y:Y(p.y),...(p.m?{moveTo:true}:{})})
      });
    }
    else if(o.t==='gambar')sl.addImage({...kotak,altText:'Ikon',data:sekali(o.kunci,()=>keDataUrl(o.w*3,o.h*3,c=>{c.scale(3,3);o.lukis(c)},true))});
    else if(o.t==='foto'){
      /* Sudut bulat dipasang sesudah berkas jadi (sudutFoto); bentuk khusus dipotong di kanvas jadi PNG transparan */
      const alt=(o.asli?'Lembar absensi':'Foto laporan')+(o.r?`|r=${Math.round(o.r/Math.min(o.w,o.h)*1e5)}`:''),sh=o.sh?{shadow:bayang()}:{};
      if(o.asli){sl.addImage({...kotak,...sh,altText:alt,data:await blobKeDataUrl(o.foto.blob)});continue}
      const im=ambil(o.foto);
      if(!im)continue;
      const k=o.bentuk?Math.min(1.5,820/Math.max(o.w,o.h)):Math.min(2,Math.max(1.3,1300/Math.max(o.w,o.h)));
      sl.addImage({...kotak,...sh,altText:alt,data:keDataUrl(o.w*k,o.h*k,(c,w,h)=>{
        if(o.bentuk){c.scale(k,k);c.translate(-o.x,-o.y);c.clip(new Path2D(o.bentuk));gambarFotoKeBox(c,im,o)}
        else gambarFotoKeBox(c,im,{x:0,y:0,w,h,crop:o.crop});
      },!!o.bentuk)});
    }
    else if(o.t==='logo')sl.addImage({...kotak,altText:'Logo',data:sekali(o.logo,()=>keDataUrl(o.logo.w,o.logo.h,(c,w,h)=>c.drawImage(o.logo.src,0,0,w,h),true))});
    else if(o.t==='ikon')sl.addImage({...kotak,altText:'Beregu',data:keDataUrl(256,256,c=>gambarIkonBeregu(c,0,0,256),true)});
    else if(o.t==='latar'){
      const k=o.k||(o.png?1:1.5);
      sl.addImage({...kotak,altText:'Latar',data:keDataUrl(o.w*k,o.h*k,c=>{c.scale(k,k);c.translate(-o.x,-o.y);o.lukis(c,o.foto?ambil(o.foto):null)},o.png,0.88)});
    }
    else if(o.t==='teks'){
      const {par,fz,lh}=o.m;
      const isi=par.flatMap(p=>p.teks.split('\n').map(teks=>({teks,b:!!(p.b||o.b)})))
        .map(({teks,b},i,a)=>({text:teks,options:{bold:b,color:hex(o.c),breakLine:i<a.length-1}}));
      /* PowerPoint menaruh garis dasar huruf di 0,77 tinggi baris; geser supaya sama dengan PDF */
      const geserY=lh/2+fz*0.345-lh*0.77;
      sl.addText(isi,{
        ...kotak,y:px(o.y+geserY),fontFace:o.serif?'Georgia':'Arial',fontSize:fz*0.75,lineSpacing:lh*0.75,
        align:o.al||'left',valign:o.va||'top',margin:0,fit:'none',wrap:true,
        ...(o.ls?{charSpacing:o.ls*0.75}:{})
      });
    }
  }
}
/* Pustaka hanya bisa membuat foto bersudut siku atau lonjong. Fotonya tetap JPEG utuh; yang diganti hanya bentuk bingkainya. */
async function sudutFoto(blob){
  if(typeof JSZip!=='function')return blob;
  const zip=await JSZip.loadAsync(blob);
  for(const n of Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n))){
    const x=await zip.file(n).async('string');
    zip.file(n,x.replace(/<p:pic>[\s\S]*?<\/p:pic>/g,p=>{
      const m=/descr="([^"|]*)\|r=(\d+)"/.exec(p);
      return m?p.replace(m[0],`descr="${m[1]}"`).replace(/<a:prstGeom prst="rect">\s*<a:avLst\/>/,`<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${m[2]}"/></a:avLst>`):p;
    }),{compression:'DEFLATE'});
  }
  return zip.generateAsync({type:'blob'}); /* foto sudah mampat, cukup disimpan apa adanya */
}

/* ===== Bangun PDF + PPTX + Thumbnail pratinjau ===== */
async function buatLaporanPaket(draf,logo,onStep){
  onStep('Memuat pembuat PDF & PPT…');
  await pastikanPustaka();

  const slides=susunSlide(draf);
  const gaya=gayaDari(draf.tema);
  const L={},gambar=new Map();

  try{
    for(const slot of SLOT_LOGO){
      const r=logo&&logo[slot];
      if(r&&r.blob)L[slot]=await decodeUpright(r.blob);
    }
    const {jsPDF}=window.jspdf;
    const pdf=new jsPDF({orientation:'landscape',unit:'px',format:[SW,SH],hotfixes:['px_scaling'],compress:true});
    const pptx=new window.PptxGenJS();
    pptx.layout='LAYOUT_WIDE'; /* 13.3333 x 7.5 inci = 1280x720 pada 96 DPI */
    pptx.title=slides[0].kepala;
    pptx.author='Beregu';
    const thumbs=[],simpanan=new Map();
    const ambil=f=>gambar.get(f.id)||null;
    for(let i=0;i<slides.length;i++){
      onStep(`Menyusun slide ${i+1} dari ${slides.length}…`);
      const adegan=gaya.tata[slides[i].tipe](slides[i],L);
      /* Hanya foto slide ini yang dibuka di memori, supaya HP tidak berat */
      const perlu=new Map(adegan.filter(o=>o.foto).map(o=>[o.foto.id,o.foto]));
      for(const [id,g] of [...gambar])if(!perlu.has(id)){g.tutup();gambar.delete(id)}
      for(const [id,f] of perlu)if(!gambar.has(id))gambar.set(id,await decodeUpright(f.blob));

      const cv=gambarSlideKanvas(adegan,ambil,1.5);
      const jpg=cv.toDataURL('image/jpeg',0.88);
      if(i>0)pdf.addPage([SW,SH],'landscape');
      pdf.addImage(jpg,'JPEG',0,0,SW,SH,undefined,'FAST');
      /* Lembar absensi: foto aslinya ditaruh di atas gambar slide supaya tulisan tetap tajam saat diperbesar */
      for(const o of adegan)if(o.asli)pdf.addImage(await blobKeDataUrl(o.foto.blob),'JPEG',o.x,o.y,o.w,o.h,undefined,'FAST');
      thumbs.push(keDataUrl(420,236,c=>c.drawImage(cv,0,0,420,236),false,0.82));
      cv.width=cv.height=0;
      await tambahSlidePptx(pptx,adegan,ambil,simpanan);
      await new Promise(r=>setTimeout(r,0));
    }
    onStep('Menyusun berkas PDF…');
    const pdfBlob=pdf.output('blob');

    onStep('Menyusun berkas PPTX (bisa diedit)…');
    /* Pustaka memberi jenis application/zip; Chrome Android lalu menyimpannya sebagai .zip */
    const isi=await pptx.write({outputType:'blob'});
    const pptxBlob=new Blob([await sudutFoto(isi)],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});

    return {
      drafId:draf.id,
      owner:draf.owner||'',
      slidesCount:slides.length,
      fotoCount:totalFotoDraf(draf),
      thumbs,
      pdfBlob,
      pptxBlob,
      pdfName:namaBerkas(draf,'pdf'),
      pptxName:namaBerkas(draf,'pptx')
    };
  }finally{
    gambar.forEach(g=>g.tutup());gambar.clear();
    Object.values(L).forEach(g=>g.tutup());
  }
}

/* ===== State UI & URL pratinjau ===== */
const st={
  open:false,
  layar:'menu', /* 'menu' | 'form' | 'hasil' (lembar hasil di atas menu) */
  daftar:[],
  draf:null,
  logo:{}, /* yang dipakai: logo sendiri, sisanya logo kantor */
  logoSendiri:{},
  kantor:KANTOR_KOSONG(),
  logoBuka:false,
  logoUrl:{},
  temaAkhir:'A',
  thumbUrls:{},
  simpanStatus:'',
  busy:false,
  busyMsg:'',
  err:'',
  info:'',
  sisaFotoInfo:'',
  hapusTanya:null,
  gagalKeluarTanya:null,
  buatTanya:false,
  hasil:null,
  pratinjauIdx:null
};

let _saveTimer=null;
let _hasilTerakhir=null; /* satu hasil terakhir di memori, supaya membukanya lagi langsung tampil */
function satukanDaftar(daftarDb,owner){
  if(!validOwner(owner))return [];
  const hasil=[];
  const ada=new Set();
  for(const rec of (daftarDb||[])){
    if(!rec||rec.owner!==owner||_dihapusIds.has(rec.id))continue;
    let d=_drafPool.get(rec.id);
    /* Jendela lain menyimpan versi lebih baru dan di sini tidak ada perubahan yang belum tersimpan: pakai yang baru */
    const basi=d&&lebihBaruDariLain(rec,d)&&!d._kotor&&!d._simpanGagal&&!_busyFoto[rec.id]&&st.draf!==d;
    if(!d||d.owner!==owner||d._dihapus||basi){
      d=rec;
      d._tersimpan=true;
      d._simpanGagal=false;
      d._errSimpan='';
      d._dasar=rec.updatedAt||0;
      _drafPool.set(d.id,d);
    }
    ada.add(d.id);
    hasil.push(d);
  }
  for(const [id,d] of _drafPool.entries()){
    if(d.owner!==owner)continue;
    if(d._dihapus||_dihapusIds.has(id)){_drafPool.delete(id);continue}
    if(!ada.has(id)){
      if(_busyFoto[id]||d._simpanGagal){hasil.push(d)}
      else if(!st.draf||st.draf.id!==id){_drafPool.delete(id)}
    }
  }
  return hasil.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
}

async function tungguSimpanAktif(){
  while(_simpanAktif.size){
    await Promise.allSettled([..._simpanAktif]);
  }
}

function lacakSimpan(p){
  _simpanAktif.add(p);
  const selesai=()=>_simpanAktif.delete(p);
  p.then(selesai,selesai);
  return p;
}

function simpanDrafLatar(d,ow,sesi){
  return lacakSimpan((async()=>{
    if(_sesiAkun!==sesi||!validOwner(ow)||d._dihapus||_dihapusIds.has(d.id))return;
    try{
      const saved=await dbSimpanDraf(d,ow);
      if(!saved||_sesiAkun!==sesi||d._dihapus||_dihapusIds.has(d.id))return;
      if(st.open&&st.layar==='menu'){
        const raw=await dbSemuaDraf(ow).catch(()=>null);
        if(raw&&_sesiAkun===sesi&&st.open&&st.layar==='menu'){
          st.daftar=satukanDaftar(raw,ow);
          renderLap();
        }
      }
    }catch(e){
      d._simpanGagal=true;
      d._errSimpan=pesanGalatSimpan(e);
    }
  })());
}

function kosongkanDrafBaru(jenis){
  const d=lengkapi({
    id:uid(),
    owner:_pemilik,
    _tersimpan:false,
    _simpanGagal:false,
    _errSimpan:'',
    jenis:jenisDari(jenis),
    area:'',
    tanggal:todayIso(),
    shift:defaultShift(),
    shiftAuto:!!defaultShift(),
    bagian:'Utilities',
    gayaSesudah:'duo',
    tema:gayaDari(st.temaAkhir).id,
    createdAt:Date.now(),
    updatedAt:Date.now()
  });
  _drafPool.set(d.id,d);
  return d;
}

function snapshotDraf(d){
  return {
    ...d,
    apd:[...(d.apd||[])],bahaya:(d.bahaya||[]).map(b=>({...b})),poin:[...(d.poin||[])],
    kotak:Object.fromEntries(KUNCI_KOTAK.map(k=>[k,{ket:(d.kotak[k]||{}).ket||'',foto:((d.kotak[k]||{}).foto||[]).map(f=>({...f}))}]))
  };
}

function pastikanThumbUrl(foto){
  if(!foto||!foto.id)return '';
  if(!st.thumbUrls[foto.id]&&foto.blob)st.thumbUrls[foto.id]=URL.createObjectURL(foto.blob);
  return st.thumbUrls[foto.id]||'';
}
function bersihkanThumbUrls(){
  Object.values(st.thumbUrls).forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});
  st.thumbUrls={};
}
let _logoSendiriKe=0; /* naik tiap logo sendiri berubah; logo kantor yang baru datang tidak membatalkan pembuatan */
function pasangLogo(){
  st.logo={...st.kantor.isi,...st.logoSendiri};
  if(st.logoSendiri.kanan)delete st.logo.gelap; /* logo kanan milik sendiri: jangan tertukar dengan logo kantor */
  perbaruiLogoUrl();
}
function kosongkanLogo(){
  st.logoSendiri={};st.kantor=KANTOR_KOSONG();st.logoBuka=false;
  pasangLogo();
}
function perbaruiLogoUrl(){
  Object.values(st.logoUrl).forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});
  st.logoUrl={};
  for(const {slot} of LOGO_DEF)if(st.logo[slot]&&st.logo[slot].blob)st.logoUrl[slot]=URL.createObjectURL(st.logo[slot].blob);
}

function kotakBentrok(d){
  const tunggu=st.busy||_busyFoto[d.id]?'disabled':'';
  return `<div class="lap-note bad" role="alert"><b>Laporan ini sudah diubah di jendela lain.</b> Perubahanmu di sini belum disimpan. Pilih salah satu:<div class="lap-row" style="margin-top:8px"><button class="lap-mini" data-lap="bentroksalin" ${tunggu}>Simpan sebagai salinan</button><button class="lap-mini" data-lap="bentrokmuat" ${tunggu}>Muat yang terbaru</button></div><div class="lap-small" style="color:inherit;margin-top:6px">Salinan: keduanya tetap ada. Muat yang terbaru: perubahan di layar ini dibuang.</div></div>`;
}

function tampilGalatDiTempat(pesan){
  st.err=pesan||'';
  if(!st.err)st.gagalKeluarTanya=null;
  const box=document.getElementById('lap-err-box');
  if(box&&st.layar==='form'&&st.draf&&st.draf._bentrok)box.innerHTML=kotakBentrok(st.draf);
  else if(box&&!st.gagalKeluarTanya)box.innerHTML=st.err?`<div class="lap-note bad" role="alert">${esc(st.err)}</div>`:'';
}

function teksStatus(d){
  const teks=st.simpanStatus||(d&&d._simpanGagal?'Gagal simpan':(d&&d._tersimpan?'Draf tersimpan':'Belum disimpan'));
  return teks==='Draf tersimpan'&&sudahJadi(d)?'Sudah jadi':teks;
}
const kelasStatus=teks=>teks==='Sudah jadi'||teks==='Draf tersimpan'?'ok':'warn';

function updateStatusBadge(){
  const el=document.getElementById('lap-save-tag');
  if(!el)return;
  const teks=teksStatus(st.draf);
  el.textContent=teks;
  el.className='lap-tag '+kelasStatus(teks);
}

function jadwalSimpan(segera=false,targetDraf=null){
  const d=targetDraf||st.draf;
  if(!d||!validOwner(_pemilik)||d._dihapus||_dihapusIds.has(d.id))return;
  /* Jangan tumpuk draf kosong: simpan hanya bila sudah ada isi atau pernah tersimpan */
  if(!drafAdaIsi(d)&&!d._tersimpan){
    if(st.draf&&st.draf.id===d.id){st.simpanStatus=d._simpanGagal?'Gagal simpan':'Belum disimpan';updateStatusBadge()}
    return;
  }
  const targetId=d.id,targetOwner=_pemilik,sesiKerja=_sesiAkun;
  if(st.draf&&st.draf.id===targetId){st.simpanStatus='Menyimpan…';updateStatusBadge()}
  clearTimeout(_saveTimer);
  _saveTimer=null;
  const jalankan=()=>lacakSimpan((async()=>{
    if(_sesiAkun!==sesiKerja||!validOwner(targetOwner)||d._dihapus||_dihapusIds.has(targetId))return;
    try{
      const saved=await dbSimpanDraf(d,targetOwner);
      if(!saved||_sesiAkun!==sesiKerja||d._dihapus||_dihapusIds.has(targetId))return;
      const raw=await dbSemuaDraf(targetOwner).catch(()=>null);
      if(_sesiAkun!==sesiKerja||d._dihapus||_dihapusIds.has(targetId))return;
      if(raw)st.daftar=satukanDaftar(raw,targetOwner);
      if(st.draf&&st.draf.id===targetId&&!d._simpanGagal){
        st.simpanStatus='Draf tersimpan';
        updateStatusBadge();
        tampilGalatDiTempat('');
      }
    }catch(e){
      if(_sesiAkun!==sesiKerja)return;
      d._simpanGagal=true;
      const msg=pesanGalatSimpan(e);
      d._errSimpan=msg;
      if(st.draf&&st.draf.id===targetId){
        st.simpanStatus='Gagal simpan';
        updateStatusBadge();
      }
      tampilGalatDiTempat(msg);
    }
  })());
  if(segera)return jalankan();
  _saveTimer=setTimeout(()=>{_saveTimer=null;jalankan()},320);
}

/* ===== Gaya CSS terisolasi (tema Beregu terang & gelap, 375 px tanpa overflow horizontal) ===== */
function pasangCss(){
  if(document.getElementById('lap-css'))return;
  const s=document.createElement('style');
  s.id='lap-css';
  s.textContent=`
body[data-tab="login"] #lap-root{display:none!important}
#lap-root{position:fixed;inset:0;z-index:45;background:var(--bg);color:var(--fg);overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;font-family:var(--font)}
#lap-root *{box-sizing:border-box}
.lap-wrap{max-width:680px;margin:0 auto;overflow-x:clip;padding:16px max(16px,env(safe-area-inset-right,0px)) calc(36px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));display:flex;flex-direction:column;gap:12px}
.lap-bar{display:flex;align-items:center;gap:10px}
.lap-back{width:44px;height:44px;border-radius:14px;background:var(--fill);border:1px solid var(--line);color:var(--fg);font-size:22px;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none}
.lap-bar h1{font-family:var(--display);font-size:24px;line-height:1.1;letter-spacing:-.02em;margin:0;font-weight:800;flex:1;min-width:0}
.lap-sub{color:var(--mute);font-size:13px;margin:2px 0 0}
.lap-small{color:var(--mute);font-size:12.5px;line-height:1.4}
.lap-card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}
.lap-card h2{font-family:var(--display);font-size:18px;font-weight:800;margin:0;letter-spacing:-.01em}
.lap-item{display:flex;align-items:center;gap:12px;min-height:48px}
.lap-grow{flex:1;min-width:0}
.lap-grow b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lap-ic{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex:none;font-family:var(--display);font-weight:800;font-size:14px}
.lap-ic.ghk{background:linear-gradient(135deg,#FFB238,#FF8A5C);color:#2A1A00}
.lap-ic.off{background:var(--fill);color:var(--dim)}
.lap-ic.jadi{background:var(--teal-bg);color:var(--teal)}
.lap-kunci{display:contents;border:0;margin:0;padding:0;min-width:0}
.lap-kunci:disabled .lap-card{opacity:.55;pointer-events:none}
.lap-kel{display:flex;flex-direction:column;gap:12px}
.lap-kel+.lap-kel{margin-top:8px}
.lap-kel h3{margin:0;font-size:0;line-height:1}
.lap-kel .lap-tag{font-size:13px;padding:5px 11px}
.lap-tag{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;padding:4px 9px;border-radius:99px;background:var(--fill);color:var(--mute);white-space:nowrap;flex:none}
.lap-tag.ok{background:var(--teal-bg);color:var(--teal)}
.lap-tag.warn{background:var(--amber-bg);color:var(--amber)}
.lap-hr{border:0;border-top:1px solid var(--line);margin:2px 0}
.lap-btn{min-height:48px;padding:0 16px;border-radius:16px;background:var(--blue);color:var(--on-blue);font-weight:700;font-size:15.5px;display:flex;align-items:center;justify-content:center;gap:8px;width:100%}
.lap-btn:disabled{opacity:.45;cursor:not-allowed}
.lap-btn.ghost{background:var(--fill);color:var(--fg);border:1px solid var(--line)}
.lap-btn.wa{background:#1FA855;color:#FFFFFF}
.lap-btn.danger{background:var(--red-bg);color:var(--red)}
.lap-mini{position:relative;overflow:hidden;min-width:44px;min-height:44px;padding:0 12px;border-radius:12px;background:var(--fill);border:1px solid var(--line);color:var(--fg);font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none}
.lap-mini.danger{background:var(--red-bg);color:var(--red);border-color:transparent}
.lap-row{display:flex;gap:10px}.lap-row>*{flex:1;min-width:0}
.lap-field{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:var(--mute)}
.lap-inp-wrap{position:relative;display:flex;align-items:center}
.lap-inp{width:100%;min-height:44px;padding:10px 12px;border-radius:12px;background:var(--fill);border:1px solid var(--line);color:var(--fg);font-size:16px;font-family:var(--font);outline:none}
.lap-inp:focus{border-color:var(--blue)}
.lap-auto{position:absolute;right:10px;font-size:10.5px;font-weight:800;color:var(--teal);letter-spacing:.03em;pointer-events:none}
textarea.lap-inp{min-height:60px;resize:vertical;line-height:1.35}
.lap-fk{display:flex;flex-direction:column;gap:10px;min-width:0}
.lap-fkh{display:flex;align-items:center;gap:8px}
.lap-no{width:26px;height:26px;border-radius:8px;background:var(--fill);font-size:12.5px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;color:var(--fg)}
.lap-thumbs{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch;max-width:100%}
.lap-th{width:92px;flex:none;display:flex;flex-direction:column;gap:4px}
.lap-th-box{width:92px;height:92px;border-radius:12px;overflow:hidden;position:relative;background:var(--fill);border:1px solid var(--line)}
.lap-th-box img{width:100%;height:100%;object-fit:cover;display:block}
.lap-th-x{position:absolute;top:0;width:44px;height:44px;display:flex;align-items:flex-start;padding:4px;background:none;border:0}
.lap-th-x{right:0;justify-content:flex-end}
.lap-th-x span{width:26px;height:26px;border-radius:50%;background:rgba(10,13,22,.74);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center}
.lap-add{position:relative;overflow:hidden;width:92px;height:92px;border-radius:12px;border:1.5px dashed var(--dim);color:var(--mute);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:24px;line-height:1;flex:none;cursor:pointer}
.lap-add small{font-size:11px;font-weight:700;margin-top:4px}
.lap-vh{position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.lap-seg{display:flex;background:var(--fill);border:1px solid var(--line);border-radius:16px;padding:4px;gap:4px}
.lap-seg button{flex:1;min-height:44px;border-radius:12px;font-size:13.5px;font-weight:700;color:var(--mute);padding:0 8px}
.lap-seg button[aria-pressed="true"]{background:var(--fg);color:var(--bg)}
.lap-logo-slot{width:84px;height:60px;border-radius:12px;border:1.5px dashed var(--dim);background:var(--fill);display:flex;align-items:center;justify-content:center;color:var(--mute);font-size:12px;font-weight:700;text-align:center;line-height:1.15;flex:none;overflow:hidden;padding:6px}
.lap-logo-slot.isi{border-style:solid;border-color:var(--line);background:#FFFFFF}
.lap-logo-slot.isi.gelap{background:#0B2E63}
.lap-logo-aksi{display:flex;gap:8px;margin-top:8px}
.lap-logo-aksi .lap-mini{cursor:pointer}
.lap-gaya{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.lap-gaya button{min-width:0;min-height:44px;padding:6px;border-radius:14px;background:var(--fill);border:2px solid transparent;color:var(--mute);font-size:12.5px;font-weight:700;line-height:1.2;display:flex;flex-direction:column;gap:6px;align-items:stretch;text-align:center}
.lap-gaya button[aria-pressed="true"]{border-color:var(--blue);color:var(--fg)}
.lap-gaya svg{display:block;width:100%;border-radius:8px}
.lap-gaya span{overflow-wrap:anywhere}
.lap-apd{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.lap-apd label{position:relative;display:flex;align-items:center;gap:9px;min-height:44px;padding:6px 10px;border-radius:12px;background:var(--fill);border:1px solid var(--line);color:var(--fg);font-size:14px;font-weight:600;line-height:1.2;cursor:pointer;min-width:0}
.lap-apd input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--blue)}
.lap-bhy{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:14px;border:1px solid var(--line)}
.lap-lama{font-size:13px;font-weight:600;color:var(--mute)}
input[type="time"].lap-inp{-webkit-appearance:none;appearance:none;min-width:0}
.lap-ic.tbm{background:linear-gradient(135deg,#5AD1C4,#3C9BE8);color:#06202A}
.lap-ic.sk{background:linear-gradient(135deg,#C9A2FF,#7F8BFF);color:#170B33}
.lap-logo-slot img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.lap-note{padding:11px 14px;border-radius:14px;font-size:13.5px;line-height:1.4;background:var(--fill);color:var(--fg)}
.lap-note.bad{background:var(--red-bg);color:var(--red)}
.lap-note.ok{background:var(--teal-bg);color:var(--teal)}
.lap-note.warn{background:var(--amber-bg);color:var(--amber)}
.lap-draf-row{display:flex;align-items:center;gap:8px}
.lap-draf-btn{flex:1;min-width:0;display:flex;align-items:center;gap:12px;text-align:left;min-height:52px;padding:4px 0}
.lap-cnt{font-size:11.5px;color:var(--mute);text-align:right;margin-top:-6px}
.lap-cnt.dekat{color:var(--amber);font-weight:700}
.lap-dim{position:fixed;inset:0;z-index:50;background:rgba(5,8,15,.55);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.lap-sheet{position:fixed;left:50%;transform:translateX(-50%);bottom:0;z-index:51;width:100%;max-width:680px;max-height:90vh;overflow-y:auto;background:var(--card);border:1px solid var(--line);border-radius:28px 28px 0 0;padding:10px 16px calc(22px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}
.lap-grab{width:40px;height:5px;border-radius:9px;background:var(--line);align-self:center}
.lap-slides{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.lap-sl{aspect-ratio:16/9;border-radius:8px;overflow:hidden;border:1px solid var(--line);background:#fff;padding:0;display:block;width:100%}
.lap-sl img{width:100%;height:100%;display:block;object-fit:cover}
.lap-file{display:flex;align-items:center;gap:10px;background:var(--fill);border-radius:14px;padding:10px 12px}
.lap-file .t{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;color:#fff;flex:none}
.lap-zoom{position:fixed;inset:0;z-index:60;background:rgba(5,8,15,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px}
.lap-zoom img{max-width:100%;max-height:76vh;border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,.5)}
`;
  document.head.appendChild(s);
}

/* ===== Render tampilan UI ===== */
function renderMenu(){
  const baris=(d,idx)=>{
      const jadi=sudahJadi(d);
      const nFoto=totalFotoDraf(d);
      const judul=judulDraf(d)?namaLaporan(d):`${JENIS[d.jenis].singkat} (belum ada ${d.jenis==='ghk'?'area':d.jenis==='sk'?'judul':'pekerjaan'})`;
      const belumSimpan=!!(d._simpanGagal||!d._tersimpan||d._kotor);
      const sedang=_busyFoto[d.id];
      const tanya=st.hapusTanya===d.id;
      return `${idx?'<hr class="lap-hr">':''}${tanya
        ?`<div class="lap-note bad"><b>Hapus ${jadi?'laporan':'draf'} ${esc(judul)}?</b> Foto${jadi?' dan hasilnya':' di draf ini'} akan terhapus dari HP.<div class="lap-row" style="margin-top:8px"><button class="lap-mini" data-lap="hapusbatal">Batal</button><button class="lap-mini danger" data-lap="hapusya" data-id="${esc(d.id)}">Ya, hapus</button></div></div>`
        :`<div class="lap-draf-row"><button class="lap-draf-btn" data-lap="${jadi?'bukajadi':'bukadraf'}" data-id="${esc(d.id)}"><div class="lap-ic ${jadi?'jadi':'off'}">${JENIS[d.jenis].kode}</div><div class="lap-grow"><b>${esc(judul)}</b><div class="lap-small">${esc(fmtTglPanjang(d.tanggal))}${d.jenis==='ghk'?` · Shift ${esc(d.shift||'—')}`:''} · ${nFoto} foto${belumSimpan?' · <span style="color:var(--amber);font-weight:700">belum tersimpan</span>':''}${sedang?' · '+esc(sedang):''}</div></div></button><button class="lap-mini danger" data-lap="hapustanya" data-id="${esc(d.id)}" aria-label="Hapus ${jadi?'laporan':'draf'} ${esc(judul)}">Hapus</button></div>`}`;
  };
  const kelompok=(nama,kelas,daftar)=>daftar.length?`<div class="lap-kel"><h3><span class="lap-tag${kelas}">${nama}</span></h3>${daftar.map(baris).join('')}</div>`:'';
  const drafHtml=st.daftar.length
    ?kelompok('Draf','',st.daftar.filter(d=>!sudahJadi(d)))+kelompok('Sudah jadi',' ok',st.daftar.filter(sudahJadi))
    :'<div class="lap-small">Belum ada draf tersimpan untuk akun ini di HP ini.</div>';

  return `<div class="lap-wrap">
    <div class="lap-bar"><button class="lap-back" data-lap="tutup" aria-label="Kembali ke Beregu">‹</button><h1>Laporan</h1></div>
    <p class="lap-sub" style="margin-top:-6px">Buat laporan kegiatan dari HP. Foto tidak diunggah ke server.</p>
    <div id="lap-err-box">${st.err&&st.layar==='menu'?`<div class="lap-note bad" role="alert">${esc(st.err)}</div>`:''}</div>
    ${st.sisaFotoInfo?`<div class="lap-note warn" role="status">${esc(st.sisaFotoInfo)}</div>`:''}
    ${st.info&&st.layar==='menu'?`<div class="lap-note ok" role="status">${esc(st.info)}</div>`:''}
    <section class="lap-card">
      <h2>Buat laporan baru</h2>
      ${Object.entries(JENIS).map(([id,j],i)=>`${i?'<hr class="lap-hr">':''}<div class="lap-item"><div class="lap-ic ${id}">${j.kode}</div><div class="lap-grow"><b>${j.nama}</b><div class="lap-small">${j.sub}</div></div><button class="lap-mini" data-lap="baru" data-v="${id}" aria-label="Buat laporan ${j.nama}">+ Buat</button></div>`).join('')}
      <hr class="lap-hr">
      <div class="lap-item"><div class="lap-ic off">DN</div><div class="lap-grow"><b>Laporan Dinas</b><div class="lap-small">Perjalanan dinas dan dokumentasi lapangan.</div></div><span class="lap-tag">Segera</span></div>
    </section>
    <section class="lap-card">
      <h2>Tersimpan di HP ini</h2>
      ${drafHtml}
      <div class="lap-small">Laporan hanya tersimpan di HP ini, khusus akun ini.</div>
    </section>
  </div>`;
}

function renderKotakFoto(def){
  const k=st.draf.kotak[def.key];
  const n=k.foto.length;
  const penuh=n>=def.maks&&!def.satu;
  const ketVal=k.ket||'';
  const baris=ketVal?ketVal.split('\n').length:0;
  const bWarn=_ketBarisWarn[def.key]||(baris>BATAS.ketBaris?`Keterangan ${baris} baris (maksimal ${BATAS.ketBaris} baris). Kurangi baris agar tetap muat di kartu laporan.`:'');
  const ketTanpaFoto=n===0&&bersihTeks(ketVal,true).trim().length>0;
  const thumbs=k.foto.map((f,idx)=>{
    const url=pastikanThumbUrl(f);
    return `<div class="lap-th">
      <div class="lap-th-box">
        <img src="${url}" alt="${esc(def.judul)} ${idx+1}">
        <button class="lap-th-x" data-lap="hapusfoto" data-k="${def.key}" data-id="${esc(f.id)}" aria-label="Hapus foto"><span>✕</span></button>
      </div>
    </div>`;
  }).join('');

  return `<div class="lap-fk">
    <div class="lap-fkh">
      <span class="lap-no">${def.no}</span>
      <b class="lap-grow">${esc(def.judul)}</b>
      ${n?`<span class="lap-tag ${n>def.maks?'warn':'ok'}">${n}/${def.maks} foto</span>`:`<span class="lap-tag${def.opsional?'':' warn'}">${def.opsional?`Opsional, maks ${def.maks}`:`Belum ada, maks ${def.maks}`}</span>`}
    </div>
    <div class="lap-thumbs">
      ${thumbs}
      ${penuh?'':`<label class="lap-add">+<small>${def.satu&&n?'Ganti':'Foto'}</small><input type="file" accept="image/*" ${def.satu?'':'multiple'} class="lap-vh" data-lap-foto="${def.key}" aria-label="${def.satu&&n?'Ganti':'Tambah'} foto ${esc(def.judul)}"></label>`}
    </div>
    ${n>def.maks?`<div class="lap-note warn">Laporan lama ini punya ${n} foto, sekarang paling banyak ${def.maks}. Semua foto tetap masuk, dibagi ke ${Math.ceil(n/def.maks)} slide. Hapus ${n-def.maks} foto bila ingin ringkas.</div>`:''}
    ${_fotoLebih[def.key]?`<div class="lap-note warn" role="status">${esc(_fotoLebih[def.key])}</div>`:''}
    ${def.info?`<div class="lap-small">${esc(def.info)}</div>`:''}
    ${def.tanpaKet?'':`<textarea class="lap-inp" rows="2" maxlength="${BATAS.ket}" data-lap-ket="${def.key}" placeholder="${esc(def.ph)}">${esc(ketVal)}</textarea>
    <div class="lap-cnt${ketVal.length>=BATAS.ket-30?' dekat':''}" data-lap-cnt="${def.key}"${ketVal.length>=140?'':' style="display:none"'}>${ketVal.length}/${BATAS.ket} karakter</div>
    <div class="lap-small" data-lap-bwarn="${def.key}" style="color:var(--amber);font-weight:600;${bWarn?'':'display:none'}">${esc(bWarn)}</div>
    <div class="lap-small" data-lap-ket-nofoto="${def.key}" style="color:var(--amber);font-weight:600;${ketTanpaFoto?'':'display:none'}">Belum ada foto: keterangan ini tidak masuk laporan.</div>`}
  </div>`;
}

function renderHasilSheet(){
  const h=st.hasil,d=st.draf;
  if(!d||d.owner!==_pemilik)return '';
  if(!h&&st.layar==='hasil')return `<div class="lap-dim" data-lap="hasiltutup"></div>
    <div class="lap-sheet" role="dialog" aria-modal="true" aria-label="Membuka laporan">
      <div class="lap-grab"></div>
      <div class="lap-bar" style="gap:8px"><div class="lap-grow"><h2 style="font-family:var(--display);font-size:21px;margin:0">${st.busy?'Membuka laporan':'Laporan belum terbuka'}</h2><p class="lap-sub">${esc(namaLaporan(d))} · ${esc(fmtTglPanjang(d.tanggal))}</p></div><button class="lap-mini" data-lap="hasiltutup" aria-label="Tutup">✕</button></div>
      ${st.busy?`<div class="lap-note ok" role="status">${esc(st.busyMsg)}</div>`:`<div class="lap-note bad" role="alert">${esc(st.err||'Laporan gagal dibuka.')}</div>
      <button class="lap-btn" data-lap="bukajadi" data-id="${esc(d.id)}">Coba lagi</button>
      <button class="lap-btn ghost" data-lap="ubah">Ubah</button>`}
    </div>`;
  if(!h||h.drafId!==d.id||h.owner!==_pemilik)return '';
  const sub=`${namaLaporan(d)} · ${fmtTglPanjang(d.tanggal)}${d.jenis==='ghk'?` · Shift ${d.shift||'—'}`:''} · ${h.fotoCount} foto · ${h.slidesCount} slide`;
  const zoomHtml=st.pratinjauIdx!=null&&h.thumbs[st.pratinjauIdx]
    ?`<div class="lap-zoom" data-lap="zoomtutup"><img src="${h.thumbs[st.pratinjauIdx]}" alt="Slide ${st.pratinjauIdx+1}"><div class="lap-small" style="color:#F3F4F8">Slide ${st.pratinjauIdx+1} dari ${h.slidesCount} · ketuk untuk tutup</div></div>`:'';
  return `<div class="lap-dim" data-lap="hasiltutup"></div>
    <div class="lap-sheet" role="dialog" aria-modal="true" aria-label="Laporan siap">
      <div class="lap-grab"></div>
      <div class="lap-bar" style="gap:8px"><div class="lap-grow"><h2 style="font-family:var(--display);font-size:21px;margin:0">Laporan siap</h2><p class="lap-sub">${esc(sub)}</p></div><button class="lap-mini" data-lap="hasiltutup" aria-label="Tutup">✕</button></div>
      <div class="lap-slides">${h.thumbs.map((u,i)=>`<button class="lap-sl" data-lap="zoom" data-idx="${i}" aria-label="Perbesar slide ${i+1}"><img src="${u}" alt="Pratinjau slide ${i+1}"></button>`).join('')}</div>
      <div class="lap-file"><span class="t" style="background:#D9452A">PDF</span><div class="lap-grow"><b>${esc(h.pdfName)}</b><div class="lap-small">${esc(fmtUkuran(h.pdfBlob.size))} · untuk dibagikan</div></div></div>
      <div class="lap-file"><span class="t" style="background:#C4572B">PPT</span><div class="lap-grow"><b>${esc(h.pptxName)}</b><div class="lap-small">${esc(fmtUkuran(h.pptxBlob.size))} · bisa diedit di PowerPoint/WPS</div></div></div>
      ${st.info?`<div class="lap-note ok" role="status">${esc(st.info)}</div>`:''}
      ${st.err?`<div class="lap-note bad" role="alert">${esc(st.err)}</div>`:''}
      ${h.tanpaLogo?'<div class="lap-note warn" role="status">Laporan ini tanpa logo. Kalau logo kantor sudah terpasang, tekan Ubah lalu Buat laporan lagi.</div>':''}
      <button class="lap-btn wa" data-lap="bagikan">Bagikan ke WhatsApp</button>
      <div class="lap-row">
        <button class="lap-btn ghost" data-lap="simpanpdf">Simpan PDF</button>
        <button class="lap-btn ghost" data-lap="simpanppt">Simpan PPT</button>
      </div>
      <button class="lap-btn ghost" data-lap="ubah">Ubah</button>
      <div class="lap-small" style="text-align:center">Foto tidak diunggah ke server. File dibuat di HP ini.</div>
    </div>${zoomHtml}`;
}

/* Satu baris; pilihan logo hanya terlihat sesudah "Ganti" */
function renderKartuLogo(){
  const sendiri=Object.keys(st.logoSendiri).length,kantor=Object.keys(st.kantor.isi).length;
  const judul=sendiri?'Logo pilihan sendiri terpasang':kantor?'Logo kantor terpasang':st.kantor.status==='ambil'?'Mengambil logo kantor…':'Logo kantor belum terambil';
  return `<section class="lap-card" id="lap-logo-kartu">
      <div class="lap-fkh"><div class="lap-grow" role="status"><b>${judul}</b>${sendiri||kantor?'':'<div class="lap-small">Laporan tetap bisa dibuat tanpa logo.</div>'}</div><button class="lap-mini" data-lap="logobuka" aria-expanded="${!!st.logoBuka}">${st.logoBuka?'Tutup':'Ganti'}</button></div>
      ${st.logoBuka?`${LOGO_DEF.map(renderLogo).join('')}${sendiri&&kantor?'<button class="lap-btn ghost" data-lap="logokantor">Kembali ke logo kantor</button>':''}
      <div class="lap-small">Logo pilihan sendiri hanya tersimpan di HP ini, khusus akun kamu.</div>`:''}
    </section>`;
}
/* Logo datang dari server saat user mungkin sedang mengetik: ganti kartunya saja */
function tampilKartuLogo(){
  const el=document.getElementById('lap-logo-kartu');
  if(el)el.outerHTML=renderKartuLogo();
}
function renderLogo(l){
  const url=st.logoUrl[l.slot],nama=l.nama.toLowerCase(),bolehHapus=st.logoSendiri[l.slot]&&!st.kantor.isi[l.slot];
  return `<div class="lap-item">
    <div class="lap-logo-slot${url?' isi':''}${l.gelap?' gelap':''}">${url?`<img src="${url}" alt="${l.nama}">`:'Kosong'}</div>
    <div class="lap-grow">
      <b>${l.nama}</b>
      <div class="lap-small">${l.ket}</div>
      <div class="lap-logo-aksi">
        <label class="lap-mini">${url?'Ganti':'Pilih'}<input type="file" accept="image/*" class="lap-vh" data-lap-logo="${l.slot}" aria-label="${url?'Ganti':'Pilih'} ${nama}"></label>
        ${bolehHapus?`<button class="lap-mini danger" data-lap="hapuslogo" data-v="${l.slot}" aria-label="Hapus ${nama}">Hapus</button>`:''}
      </div>
    </div>
  </div>`;
}

/* Isian teks. kunci boleh bertingkat: 'bahaya.0.a', 'poin.2'. Penghitung muncul saat mendekati batas. */
const ambilIsi=(d,kunci)=>kunci.split('.').reduce((o,k)=>o==null?'':o[k],d)||'';
const batasIsi=kunci=>BATAS[/^bahaya\.\d\.b$/.test(kunci)?'cegah':kunci.split('.')[0]];
const hitungIsi=(v,maks)=>`<span class="lap-cnt${v.length>=maks?' dekat':''}" style="margin:0${v.length>=maks*0.7?'':';display:none'}">${v.length}/${maks} karakter</span>`;
function isian(kunci,label,o={}){
  const v=ambilIsi(st.draf,kunci),maks=batasIsi(kunci);
  return `<label class="lap-field">${label}${o.ops?' (opsional)':''}
        <input class="lap-inp" type="${o.tipe||'text'}" data-lap-inp="${kunci}" ${o.tipe?'':`maxlength="${maks}"`} ${o.angka?'inputmode="numeric" pattern="[0-9]*"':''} placeholder="${esc(o.ph||'')}" value="${esc(v)}">
        ${o.tipe||o.angka?'':hitungIsi(v,maks)}</label>`;
}
function teksLama(d){
  const a=keMenit(d.mulai),b=keMenit(d.selesai),l=lamaWaktu(d.mulai,d.selesai);
  if(l)return `Lamanya ${l}${b<a?' (lewat tengah malam)':''}.`;
  if(a!=null&&a===b)return 'Waktu mulai dan selesai masih sama.';
  return a==null&&b==null?'Lamanya dihitung sendiri.':'Isi mulai dan selesai supaya waktunya tampil.';
}
const isianWaktu=()=>`<div class="lap-row">${isian('mulai','Mulai',{tipe:'time'})}${isian('selesai','Selesai',{tipe:'time'})}</div>
      <div class="lap-lama" data-lap-lama>${esc(teksLama(st.draf))}</div>`;
const isianTanggal=d=>`<label class="lap-field">Tanggal
        <input class="lap-inp" type="date" data-lap-inp="tanggal" value="${esc(d.tanggal)}">
      </label>`;
function renderIsianRapat(d){
  if(d.jenis==='sk')return `<section class="lap-card">
      ${isian('judul','Judul materi',{ph:'Contoh: Membaca getaran pompa sejak dini'})}
      ${isian('penyampai','Penyampai',{ph:'Nama penyampai'})}
      ${isian('lokasi','Tempat',{ph:'Contoh: Ruang Rapat Utilities'})}
      ${isianTanggal(d)}
      ${isianWaktu()}
      ${isian('jumlah','Jumlah peserta',{angka:true,ops:true,ph:'Contoh: 18'})}
    </section>
    <section class="lap-card">
      <div class="lap-fkh"><b class="lap-grow">Poin penting</b><span class="lap-tag">Opsional, maks ${MAKS.poin}</span></div>
      ${d.poin.map((_,i)=>isian('poin.'+i,`Poin ${i+1}`,{ph:i?'':'Contoh: Kenali bunyi saat normal'})).join('')}
      ${d.poin.length<MAKS.poin?'<button class="lap-btn ghost" data-lap="tambahpoin">+ Tambah poin</button>':''}
    </section>`;
  return `<section class="lap-card">
      ${isian('pekerjaan','Pekerjaan',{ph:'Contoh: Penggantian gasket pompa'})}
      ${isian('lokasi','Lokasi',{ph:'Contoh: Area Pompa 053, Utilities'})}
      ${isian('pt','PT pelaksana',{ph:'Nama perusahaan pelaksana'})}
      ${isianTanggal(d)}
      ${isian('jumlah','Total pekerja',{angka:true,ph:'Contoh: 14'})}
      ${isianWaktu()}
    </section>
    <section class="lap-card">
      <div class="lap-fkh"><b class="lap-grow">Alat pelindung diri</b><span class="lap-tag">Opsional</span></div>
      <div class="lap-apd">${APD.map(([k,n])=>`<label><input type="checkbox" data-lap-apd="${k}" ${d.apd.includes(k)?'checked':''}><span>${n}</span></label>`).join('')}</div>
      <hr class="lap-hr">
      <div class="lap-fkh"><b class="lap-grow">Bahaya dan pencegahan</b><span class="lap-tag">Opsional, maks ${MAKS.bahaya}</span></div>
      ${d.bahaya.map((_,i)=>`<div class="lap-bhy">${isian(`bahaya.${i}.a`,`Bahaya ${i+1}`,{ph:i?'':'Contoh: Lantai licin'})}${isian(`bahaya.${i}.b`,'Pencegahan',{ph:i?'':'Contoh: Pasang alas dan rambu'})}</div>`).join('')}
      ${d.bahaya.length<MAKS.bahaya?'<button class="lap-btn ghost" data-lap="tambahbahaya">+ Tambah bahaya</button>':''}
      <hr class="lap-hr">
      ${isian('pemimpin','Pemimpin toolbox',{ops:true,ph:'Nama pemimpin'})}
      ${isian('izin','Nomor izin kerja',{ops:true,ph:'Contoh: IK-12345'})}
    </section>`;
}
const teksKurang=k=>k.length?`Belum diisi: ${gabungDan(k)}.`:'';
/* Saat mengetik: hanya tombol dan catatannya yang diperbarui, supaya papan ketik tidak tertutup */
function perbaruiKurang(){
  const d=st.draf,b=document.getElementById('lap-buat'),t=document.getElementById('lap-kurang');
  if(!d)return;
  const k=isianKurang(d);
  if(b&&!st.busy&&!_busyFoto[d.id])b.disabled=!!k.length;
  if(t){t.textContent=teksKurang(k);t.style.display=k.length?'':'none'}
}

function renderForm(){
  const d=st.draf,J=JENIS[d.jenis],ghk=d.jenis==='ghk';
  const kurang=isianKurang(d);
  const fotoMsg=_busyFoto[d.id]||'';
  const sedangBusy=st.busy||!!fotoMsg;
  const bisaBuat=!kurang.length&&!sedangBusy;
  const tanpaFoto=kotakKetTanpaFoto(d);
  const daftarTanpaFoto=tanpaFoto.map(x=>x.judul).join(', ');
  const badgeText=teksStatus(d);
  const gagalBox=d._bentrok?kotakBentrok(d):st.gagalKeluarTanya&&!st.hasil
    ?`<div class="lap-note bad" role="alert"><div><b>Simpan gagal.</b> ${esc(st.err||'Perubahan terakhir belum tersimpan ke HP.')}</div><div class="lap-small" style="color:inherit;margin-top:4px">${st.gagalKeluarTanya==='tutup'?'Kalau ditutup sekarang, perubahan belum tersimpan ke HP (masih ada sementara di sesi ini).':'Kalau ke daftar draf, kamu bisa menghapus draf lama dulu lalu simpan lagi.'}</div><div class="lap-row" style="margin-top:8px"><button class="lap-mini" data-lap="gagalkeluarbatal">Tetap di sini</button><button class="lap-mini danger" data-lap="${st.gagalKeluarTanya==='tutup'?'gagaltutupya':'gagalkeluarya'}">${st.gagalKeluarTanya==='tutup'?'Tutup Laporan':'Ke daftar draf'}</button></div></div>`
    :(st.err&&!st.hasil?`<div class="lap-note bad" role="alert">${esc(st.err)}</div>`:'');
  return `<div class="lap-wrap">
    <div class="lap-bar">
      <button class="lap-back" data-lap="kemenu" aria-label="Kembali ke daftar laporan">‹</button>
      <h1>${d._tersimpan&&judulDraf(d)?`Edit ${J.singkat}`:`${J.singkat} baru`}</h1>
      <span id="lap-save-tag" class="lap-tag ${kelasStatus(badgeText)}">${esc(badgeText)}</span>
    </div>
    <div id="lap-err-box">${gagalBox}</div>
    ${d._bentrok&&st.err&&st.err!==d._errSimpan&&!st.hasil?`<div class="lap-note bad" role="alert">${esc(st.err)}</div>`:''}
    ${st.info&&!st.hasil?`<div class="lap-note ok" role="status">${esc(st.info)}</div>`:''}
    ${sedangBusy?`<div class="lap-note ok" role="status">${esc(st.busy?st.busyMsg:fotoMsg)}</div>`:''}
    <fieldset class="lap-kunci" ${st.busy?'disabled':''}>
    ${ghk?`<section class="lap-card">
      <label class="lap-field">Area / unit
        <input class="lap-inp" type="text" data-lap-inp="area" maxlength="${BATAS.area}" placeholder="Contoh: 053 S 101" value="${esc(d.area)}">
      </label>
      <label class="lap-field">Tanggal
        <input class="lap-inp" type="date" data-lap-inp="tanggal" value="${esc(d.tanggal)}">
      </label>
      <div class="lap-row">
        <label class="lap-field">Shift
          <span class="lap-inp-wrap">
            <input class="lap-inp" type="text" data-lap-inp="shift" maxlength="${BATAS.shift}" value="${esc(d.shift)}" style="${d.shiftAuto?'padding-right:76px':''}">
            ${d.shiftAuto?'<span class="lap-auto">OTOMATIS</span>':''}
          </span>
        </label>
        <label class="lap-field">Bagian
          <input class="lap-inp" type="text" data-lap-inp="bagian" maxlength="${BATAS.bagian}" placeholder="Utilities" value="${esc(d.bagian)}">
        </label>
      </div>
    </section>`:renderIsianRapat(d)}

    <section class="lap-card">
      ${kotakJenis(d.jenis).map((def,i)=>`${i?'<hr class="lap-hr">':''}${renderKotakFoto(def)}`).join('')}
    </section>

    ${ghk?`<section class="lap-card">
      <div class="lap-fkh"><b class="lap-grow">Sekilas kegiatan</b><span class="lap-tag">Opsional</span></div>
      <div class="lap-small">Kalau diisi, jadi satu slide ringkas sesudah sampul. Kosongkan bila tidak perlu.</div>
      ${isian('jumlah','Jumlah peserta',{angka:true,ph:'Contoh: 12'})}
      ${isianWaktu()}
      ${isian('lokasi','Lokasi',{ph:'Contoh: Sisi barat pompa 053'})}
    </section>`:''}

    <section class="lap-card">
      <div class="lap-fkh"><b class="lap-grow">Gaya laporan</b></div>
      <div class="lap-gaya" role="group" aria-label="Gaya laporan">
        ${GAYA.map(g=>`<button data-lap="tema" data-v="${g.id}" aria-pressed="${gayaDari(d.tema).id===g.id}">${g.mini}<span>${esc(g.nama)}</span></button>`).join('')}
      </div>
      ${ghk?`<hr class="lap-hr">
      <div class="lap-fkh"><b class="lap-grow">Slide Sesudah</b></div>
      <div class="lap-seg" role="group" aria-label="Slide Sesudah">
        <button data-lap="gaya" data-v="sendiri" aria-pressed="${d.gayaSesudah==='sendiri'}">Sendiri</button>
        <button data-lap="gaya" data-v="duo" aria-pressed="${d.gayaSesudah!=='sendiri'}">Sebelum | Sesudah</button>
      </div>`:''}
    </section>

    ${renderKartuLogo()}
    </fieldset>

    <div id="lap-ket-warn">${tanpaFoto.length?`<div class="lap-note warn" role="status">Keterangan di ${esc(daftarTanpaFoto)} tidak masuk laporan karena belum ada fotonya.</div>`:''}</div>
    ${st.buatTanya&&tanpaFoto.length?`<div class="lap-note warn" role="alert"><b>Keterangan di ${esc(daftarTanpaFoto)} belum ada fotonya</b> sehingga tidak akan masuk ke laporan.<div class="lap-row" style="margin-top:8px"><button class="lap-mini" data-lap="buatbatal">Kembali</button><button class="lap-mini" style="background:var(--blue);color:var(--on-blue);border-color:transparent" data-lap="buatya">Tetap buat laporan</button></div></div>`
    :`<button class="lap-btn" id="lap-buat" data-lap="buat" ${bisaBuat?'':'disabled'}>${sedangBusy?esc(st.busy?st.busyMsg:fotoMsg):'Buat laporan'}</button>`}
    <div class="lap-small" id="lap-kurang" style="text-align:center;margin-top:-4px${kurang.length?'':';display:none'}">${esc(teksKurang(kurang))}</div>
  </div>${renderHasilSheet()}`;
}

function renderLap(){
  let root=document.getElementById('lap-root');
  if(!st.open){if(root)root.remove();return}
  pasangCss();
  if(!root){
    root=document.createElement('div');
    root.id='lap-root';
    root.setAttribute('role','region');
    root.setAttribute('aria-label','Laporan kegiatan');
    document.body.appendChild(root);
    ikatEvent(root);
  }
  const y=root.scrollTop;
  const ae=document.activeElement;
  let fokusAttr=null,fokusKey=null,selA=null,selB=null;
  if(ae&&root.contains(ae)&&ae.dataset){
    if(ae.dataset.lapInp){fokusAttr='data-lap-inp';fokusKey=ae.dataset.lapInp}
    else if(ae.dataset.lapKet){fokusAttr='data-lap-ket';fokusKey=ae.dataset.lapKet}
    if(fokusKey&&typeof ae.selectionStart==='number'){selA=ae.selectionStart;selB=ae.selectionEnd}
  }
  root.innerHTML=st.layar==='form'&&st.draf?renderForm():renderMenu()+(st.layar==='hasil'?renderHasilSheet():'');
  if(fokusKey){
    const amanKey=String(fokusKey).replace(/[^a-zA-Z0-9_.-]/g,'');
    const el=root.querySelector(`[${fokusAttr}="${amanKey}"]`);
    if(el){
      el.focus({preventScroll:true});
      if(selA!=null&&typeof el.setSelectionRange==='function')try{el.setSelectionRange(selA,selB)}catch(e){}
    }
  }
  root.scrollTop=y;
}

/* ===== Simpan & Bagikan berkas ===== */
function unduhBlob(blob,nama){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}

async function bagikanHasil(){
  const h=st.hasil;if(!h)return;
  st.err='';st.info='';
  try{
    const file=new File([h.pdfBlob],h.pdfName,{type:'application/pdf'});
    if(navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share){
      await navigator.share({
        title:`Laporan ${namaLaporan(st.draf)}`,
        text:`Laporan ${namaLaporan(st.draf)} (${fmtTglPendek(st.draf.tanggal)})`,
        files:[file]
      });
      st.info='Berkas dikirim ke menu berbagi.';
      renderLap();
      return;
    }
    st.info='HP/browser ini belum mendukung berbagi berkas langsung. Pakai tombol Simpan PDF atau Simpan PPT di bawah.';
    renderLap();
  }catch(e){
    if(e&&e.name==='AbortError')return;
    st.info='Berbagi langsung gagal. Pakai tombol Simpan PDF atau Simpan PPT di bawah.';
    renderLap();
  }
}

/* Logo diganti dari form laporan ini: hasil lamanya tidak berlaku lagi. Laporan lain menyimpan logonya sendiri. */
function logoDrafBerubah(asal){
  /* asal = laporan tempat logo dipilih; laporan yang sedang terbuka di form juga memakai logo baru itu */
  for(const d of new Set([asal,st.layar==='form'?st.draf:null])){
    if(!d||d._dihapus)continue;
    if(st.hasil&&st.hasil.drafId===d.id&&st.layar==='form'){
      st.hasil=null;st.pratinjauIdx=null;
      st.err='Logo berubah. Buat laporan lagi supaya hasilnya terbaru.';
    }
    if(_hasilTerakhir&&_hasilTerakhir.drafId===d.id)_hasilTerakhir=null;
    if(d.jadi){
      d.jadi=null;d._kotor=true;d._versiEdit=(d._versiEdit||0)+1;
      jadwalSimpan(true,d);
    }
    if(st.layar==='hasil'&&st.draf&&st.draf.id===d.id){
      /* Lembar hasil dibuka dari daftar selagi logonya diproses: cabut, jangan sampai logo lama terkirim */
      tutupHasil();
      st.err='Logo laporan ini berubah. Buka laporannya, lalu buat lagi supaya hasilnya terbaru.';
    }
  }
}

/* Buka laporan Sudah jadi: hasil dibuat ulang dari foto dan logo yang tersimpan bersamanya */
async function bukaHasil(d){
  const jobId=++_buatJobId,sesi=_sesiAkun,jadi=d.jadi;
  st.draf=d;st.layar='hasil';st.hasil=null;st.pratinjauIdx=null;st.simpanStatus='';
  st.busy=false;st.busyMsg='';st.buatTanya=false;st.gagalKeluarTanya=null;st.hapusTanya=null;
  const h=_hasilTerakhir;
  if(h&&h.drafId===d.id&&h.owner===_pemilik&&h.pada===jadi.pada&&h.sidik===jadi.sidik){st.hasil=h;renderLap();return}
  const masih=()=>_sesiAkun===sesi&&jobId===_buatJobId&&st.open&&st.layar==='hasil'&&st.draf===d;
  st.busy=true;st.busyMsg='Menyiapkan laporan…';renderLap();
  try{
    const paket=await buatLaporanPaket(snapshotDraf(d),jadi.logo||{},msg=>{if(masih()){st.busyMsg=msg;renderLap()}});
    if(!masih())return;
    if(d.jadi!==jadi||!sudahJadi(d))throw new Error('Isi laporan berubah. Tekan Ubah lalu buat lagi.');
    paket.sidik=jadi.sidik;paket.pada=jadi.pada;paket.tanpaLogo=!Object.keys(jadi.logo||{}).length;
    st.hasil=_hasilTerakhir=paket;
  }catch(err){
    if(!masih())return;
    st.err=`${err&&err.message?err.message:'Laporan gagal dibuka.'} Foto dan isian tetap tersimpan.`;
  }
  st.busy=false;st.busyMsg='';renderLap();
}

function tutupHasil(){
  st.hasil=null;st.pratinjauIdx=null;
  if(st.layar==='hasil'){_buatJobId++;st.busy=false;st.busyMsg='';st.err='';st.info='';st.draf=null;st.layar='menu'}
  renderLap();
}

/* Hasil hanya boleh dibagikan atau disimpan bila isinya masih sama dengan laporan sekarang */
function hasilBerlaku(){
  if(!st.hasil||!st.draf)return false;
  if(st.hasil.drafId===st.draf.id&&st.hasil.sidik===sidikDraf(st.draf))return true;
  st.hasil=null;st.pratinjauIdx=null;
  st.err='Isi laporan sudah berubah. Buat laporan lagi supaya hasilnya terbaru.';
  renderLap();
  return false;
}

/* ===== Event listener terisolasi di #lap-root ===== */
function perbaruiInfoKet(root,key){
  if(!root||!st.draf)return;
  const k=st.draf.kotak[key];
  const teks=(k&&k.ket)||'';
  const cnt=root.querySelector(`[data-lap-cnt="${key}"]`);
  if(cnt){
    cnt.textContent=`${teks.length}/${BATAS.ket} karakter`;
    cnt.style.display=teks.length>=140?'':'none';
    cnt.className='lap-cnt'+(teks.length>=BATAS.ket-30?' dekat':'');
  }
  const bw=root.querySelector(`[data-lap-bwarn="${key}"]`);
  if(bw){
    const msg=_ketBarisWarn[key]||'';
    bw.textContent=msg;
    bw.style.display=msg?'':'none';
  }
  const nf=root.querySelector(`[data-lap-ket-nofoto="${key}"]`);
  if(nf){
    const tampil=(!k.foto||!k.foto.length)&&bersihTeks(teks,true).trim().length>0;
    nf.style.display=tampil?'':'none';
  }
  const warnBox=document.getElementById('lap-ket-warn');
  if(warnBox){
    const tf=kotakKetTanpaFoto(st.draf);
    warnBox.innerHTML=tf.length?`<div class="lap-note warn" role="status">Keterangan di ${esc(tf.map(x=>x.judul).join(', '))} tidak masuk laporan karena belum ada fotonya.</div>`:'';
  }
}

function ikatEvent(root){
  root.addEventListener('keydown',e=>{
    if(e.key!=='Enter')return;
    const ket=e.target.closest('[data-lap-ket]');
    if(!ket||!st.draf)return;
    const val=ket.value||'';
    if(val.split('\n').length<BATAS.ketBaris)return;
    const a=typeof ket.selectionStart==='number'?ket.selectionStart:val.length;
    const b=typeof ket.selectionEnd==='number'?ket.selectionEnd:a;
    if(val.slice(a,b).includes('\n'))return;
    e.preventDefault();
    const key=ket.dataset.lapKet;
    _ketBarisWarn[key]=`Keterangan dibatasi maksimal ${BATAS.ketBaris} baris agar tetap muat di kartu laporan.`;
    perbaruiInfoKet(root,key);
  });

  root.addEventListener('paste',e=>{
    const ket=e.target.closest('[data-lap-ket]');
    if(!ket||!st.draf)return;
    const cd=e.clipboardData;
    const rawPaste=cd&&typeof cd.getData==='function'?(cd.getData('text/plain')||cd.getData('text')||''):'';
    if(!rawPaste)return;
    const val=ket.value||'';
    const prevBersih=bersihTeks(val,true);
    const barisLama=prevBersih?prevBersih.split('\n').length:0;
    if(barisLama<=0)return;
    const a=typeof ket.selectionStart==='number'?ket.selectionStart:val.length;
    const b=typeof ket.selectionEnd==='number'?ket.selectionEnd:a;
    const calon=bersihTeks(val.slice(0,a)+rawPaste+val.slice(b),true);
    const barisCalon=calon?calon.split('\n').length:0;
    if(barisCalon>BATAS.ketBaris&&barisCalon>barisLama){
      e.preventDefault();
      const key=ket.dataset.lapKet;
      _ketBarisWarn[key]=`Keterangan dibatasi maksimal ${BATAS.ketBaris} baris agar tetap muat di kartu laporan.`;
      perbaruiInfoKet(root,key);
    }
  });

  const terkunci=()=>st.busy&&st.layar==='form';
  root.addEventListener('input',e=>{
    if(terkunci())return;
    const inp=e.target.closest('[data-lap-inp]');
    if(inp&&st.draf){
      const k=inp.dataset.lapInp;
      let bersih=bersihTeks(inp.value,false);
      if(k==='jumlah')bersih=bersih.replace(/\D/g,'');
      if(bersih!==inp.value)inp.value=bersih;
      const jalur=k.split('.'),ujung=jalur.pop(),wadah=jalur.reduce((o,x)=>o[x],st.draf);
      wadah[ujung]=bersih;
      const cnt=inp.parentElement&&inp.parentElement.querySelector('.lap-cnt'),maks=batasIsi(k);
      if(cnt){cnt.textContent=`${bersih.length}/${maks} karakter`;cnt.style.display=bersih.length>=maks*0.7?'':'none';cnt.className='lap-cnt'+(bersih.length>=maks?' dekat':'')}
      if(k==='mulai'||k==='selesai'){const l=root.querySelector('[data-lap-lama]');if(l)l.textContent=teksLama(st.draf)}
      perbaruiKurang();
      st.draf._kotor=true;
      st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      if(k==='shift'){
        st.draf.shiftAuto=false;
        const auto=inp.parentElement&&inp.parentElement.querySelector('.lap-auto');
        if(auto)auto.remove();
        inp.style.paddingRight='';
      }
      jadwalSimpan(false);
      return;
    }
    const ket=e.target.closest('[data-lap-ket]');
    if(ket&&st.draf){
      const key=ket.dataset.lapKet;
      const prev=st.draf.kotak[key].ket||'';
      const bersihIn=bersihTeks(ket.value,true);
      const barisLama=prev?prev.split('\n').length:0;
      const barisBaru=bersihIn?bersihIn.split('\n').length:0;
      let bersih=bersihIn;
      let ditolakTengah=false;
      let dipotong=false;
      if(barisLama>0&&barisBaru>BATAS.ketBaris&&barisBaru>barisLama){
        ditolakTengah=true;
        bersih=prev;
        const pos=typeof ket.selectionStart==='number'?ket.selectionStart:bersihIn.length;
        let kPos=Math.min(pos,prev.length);
        const delta=bersihIn.length-prev.length;
        if(delta>0&&pos>=delta&&bersihIn.slice(0,pos-delta)+bersihIn.slice(pos)===prev){
          kPos=pos-delta;
        }
        ket.value=prev;
        try{ket.setSelectionRange(kPos,kPos)}catch(err){}
      }else{
        const hasil=batasiKetBaris(bersihIn,BATAS.ketBaris);
        bersih=hasil.teks;
        dipotong=hasil.dipotong;
        if(bersih!==ket.value){
          const pos=ket.selectionStart;
          ket.value=bersih;
          if(typeof pos==='number'){
            const p=Math.min(pos,bersih.length);
            try{ket.setSelectionRange(p,p)}catch(err){}
          }
        }
      }
      const hasilBaris=bersih?bersih.split('\n').length:0;
      st.draf.kotak[key].ket=bersih;
      if(!ditolakTengah){
        st.draf._kotor=true;
        st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      }
      if(ditolakTengah||dipotong){
        _ketBarisWarn[key]=`Keterangan dibatasi maksimal ${BATAS.ketBaris} baris agar tetap muat di kartu laporan.`;
      }else if(hasilBaris>=BATAS.ketBaris){
        _ketBarisWarn[key]=`Sudah ${BATAS.ketBaris} baris (batas maksimal agar muat di kartu laporan).`;
      }else{
        delete _ketBarisWarn[key];
      }
      if(st.buatTanya){st.buatTanya=false;renderLap()}
      else perbaruiInfoKet(root,key);
      if(!ditolakTengah)jadwalSimpan(false);
    }
  });

  root.addEventListener('change',async e=>{
    if(terkunci())return;
    const aInp=e.target.closest('[data-lap-apd]');
    if(aInp&&st.draf){
      const k=aInp.dataset.lapApd;
      st.draf.apd=st.draf.apd.filter(x=>x!==k).concat(aInp.checked?[k]:[]);
      st.draf._kotor=true;st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      jadwalSimpan(false);return;
    }
    const fInp=e.target.closest('[data-lap-foto]');
    if(fInp&&st.draf){
      const key=fInp.dataset.lapFoto;
      const def=defKotak(key),semua=[...(fInp.files||[])],ruang=def.satu?1:Math.max(0,def.maks-st.draf.kotak[key].foto.length),files=semua.slice(0,ruang);
      fInp.value='';
      if(!semua.length)return;
      delete _fotoLebih[key];
      if(semua.length>ruang)_fotoLebih[key]=ruang
        ?`${def.judul} paling banyak ${def.maks} foto. Diambil ${ruang} foto pertama, ${semua.length-ruang} foto lainnya tidak dimasukkan.`
        :`${def.judul} sudah penuh (${def.maks} foto). Hapus satu dulu kalau ingin mengganti.`;
      if(!files.length){renderLap();return}

      /* Kunci target draf & pemilik sejak awal: pindah draf / kembali ke menu tidak memindahkan atau membuang foto */
      const targetDraf=st.draf;
      const targetId=targetDraf.id;
      const targetOwner=_pemilik;
      const sesiKerja=_sesiAkun;
      const jobKey=uid();
      _fotoJobs.set(jobKey,{owner:targetOwner,drafId:targetId,sisa:files.length});
      const gagal=[];
      const masihBoleh=()=>_sesiAkun===sesiKerja&&!targetDraf._dihapus&&!_dihapusIds.has(targetId);
      if(st.buatTanya)st.buatTanya=false;

      for(let i=0;i<files.length;i++){
        if(!masihBoleh())break; /* akun keluar/berganti atau draf dihapus: hentikan bersih */
        _busyFoto[targetId]=`Memproses foto ${i+1}/${files.length}…`;
        if(st.open&&((st.draf&&st.draf.id===targetId)||st.layar==='menu'))renderLap();
        try{
          const item=await prosesFotoFile(files[i],def.utuh?2200:1600,0.82,false); /* lembar absensi lebih rinci */
          if(!masihBoleh())break;
          const isiKotak=targetDraf.kotak[key].foto;
          if(def.satu)targetDraf.kotak[key].foto=[item];
          else if(isiKotak.length<def.maks)isiKotak.push(item);
          else{ /* dua pilihan foto berjalan bersamaan dan kotaknya keburu penuh */
            if(st.draf===targetDraf)_fotoLebih[key]=`${def.judul} sudah penuh (${def.maks} foto). Sebagian foto tidak dimasukkan.`;
            const jb=_fotoJobs.get(jobKey);if(jb)jb.sisa=0;
            break;
          }
          targetDraf._kotor=true;
          targetDraf._versiEdit=(targetDraf._versiEdit||0)+1;
          const job=_fotoJobs.get(jobKey);
          if(job)job.sisa=Math.max(0,files.length-(i+1));
          try{
            const saved=await lacakSimpan(dbSimpanDraf(targetDraf,targetOwner));
            if(!saved||!masihBoleh())break;
            if(!targetDraf._simpanGagal&&masihBoleh()&&st.open&&st.draf&&st.draf.id===targetId&&!gagal.length){
              st.simpanStatus='Draf tersimpan';
              tampilGalatDiTempat('');
            }
          }catch(saveErr){
            targetDraf._simpanGagal=true;
            const msg=pesanGalatSimpan(saveErr);
            targetDraf._errSimpan=msg;
            if(masihBoleh()&&st.open&&st.draf&&st.draf.id===targetId){
              st.simpanStatus='Gagal simpan';
              updateStatusBadge();
              tampilGalatDiTempat(msg);
            }
          }
        }catch(err){
          const job=_fotoJobs.get(jobKey);
          if(job&&masihBoleh())job.sisa=Math.max(0,files.length-(i+1));
          gagal.push(err&&err.message?err.message:files[i].name);
        }
      }
      if(_sesiAkun!==sesiKerja){
        const job=_fotoJobs.get(jobKey);
        if(job&&job.sisa>0&&!targetDraf._dihapus&&!_dihapusIds.has(targetId)){
          catatFotoTerhenti(targetOwner,job.sisa);
        }
        _fotoJobs.delete(jobKey);
        return;
      }
      _fotoJobs.delete(jobKey);
      delete _busyFoto[targetId];
      const raw=await dbSemuaDraf(targetOwner).catch(()=>null);
      if(_sesiAkun!==sesiKerja)return;
      if(raw)st.daftar=satukanDaftar(raw,targetOwner);
      if(targetDraf._dihapus||_dihapusIds.has(targetId)){
        if(st.open&&st.layar==='menu')renderLap();
        return;
      }
      if(st.draf&&st.draf.id===targetId){
        st.simpanStatus=targetDraf._simpanGagal?'Gagal simpan':(targetDraf._tersimpan?'Draf tersimpan':'Belum disimpan');
        if(gagal.length){
          const msgFoto=`Sebagian foto gagal dibaca: ${gagal.join('; ')}. Isian lain tetap aman.`;
          st.err=targetDraf._simpanGagal&&targetDraf._errSimpan?`${targetDraf._errSimpan} ${msgFoto}`:msgFoto;
        }else if(!targetDraf._simpanGagal){
          st.err='';
        }
      }
      if(st.open&&((st.draf&&st.draf.id===targetId)||st.layar==='menu'))renderLap();
      return;
    }

    const lInp=e.target.closest('[data-lap-logo]');
    if(lInp){
      const file=lInp.files&&lInp.files[0],slot=lInp.dataset.lapLogo;
      lInp.value='';
      if(!file)return;
      const targetOwner=_pemilik,sesiKerja=_sesiAkun,asal=st.draf,jobId=_buatJobId;
      st.busy=true;st.busyMsg='Menyimpan logo…';st.err='';renderLap();
      try{
        const item=await prosesFotoFile(file,600,0.9,true);
        if(_sesiAkun!==sesiKerja)return;
        await dbSimpanLogo(targetOwner,item,slot);
        if(_sesiAkun!==sesiKerja)return;
        st.logoSendiri={...st.logoSendiri,[slot]:{...item,owner:targetOwner}};
        _logoSendiriKe++;pasangLogo();
        logoDrafBerubah(asal);
      }catch(err){
        if(_sesiAkun===sesiKerja)st.err=pesanGalatSimpan(err);
      }
      if(_sesiAkun===sesiKerja){if(_buatJobId===jobId){st.busy=false;st.busyMsg=''}renderLap()}
    }
  });

  root.addEventListener('click',async e=>{
    const btn=e.target.closest('[data-lap]');
    if(!btn||btn.disabled)return;
    const act=btn.dataset.lap;
    if(terkunci()&&['hapusfoto','tambahpoin','tambahbahaya','gaya','tema','logobuka','logokantor','hapuslogo','buat','buatya','bentroksalin','bentrokmuat'].includes(act))return;
    st.err='';st.info='';

    if(act==='tutup'){tutupLaporan();return}
    if((act==='bentroksalin'||act==='bentrokmuat')&&st.draf&&st.draf._bentrok&&!_busyFoto[st.draf.id]){
      const lama=st.draf,sesi=_sesiAkun,ow=_pemilik;
      clearTimeout(_saveTimer);_saveTimer=null;
      st.gagalKeluarTanya=null;st.hasil=null;st.busy=true;st.busyMsg=act==='bentroksalin'?'Menyimpan salinan…':'Memuat yang terbaru…';renderLap();
      let baru=null,galat='';
      try{
        if(act==='bentroksalin'){
          baru={...snapshotDraf(lama),id:uid(),jadi:null,createdAt:Date.now(),_dasar:0,_bentrok:false,_tersimpan:false,_simpanGagal:false,_errSimpan:'',_saveSeq:0};
          await lacakSimpan(dbSimpanDraf(baru,ow));
        }else{
          baru=(await dbSemuaDraf(ow)).find(r=>r.id===lama.id)||null;
          if(!baru)throw new Error('Versi terbarunya sudah dihapus di jendela lain. Simpan sebagai salinan supaya isian di sini tidak hilang.');
          Object.assign(baru,{_tersimpan:true,_simpanGagal:false,_errSimpan:'',_dasar:baru.updatedAt||0});
        }
      }catch(err){galat=act==='bentroksalin'?pesanGalatSimpan(err):(err.message||'Gagal memuat.');baru=null}
      if(_sesiAkun!==sesi||st.draf!==lama)return;
      st.busy=false;st.busyMsg='';
      if(baru){
        _drafPool.delete(lama.id);
        _drafPool.set(baru.id,baru);
        st.draf=baru;st.simpanStatus='Draf tersimpan';_ketBarisWarn={};_fotoLebih={};bersihkanThumbUrls();
        st.info=act==='bentroksalin'?'Tersimpan sebagai salinan. Laporan dari jendela lain tetap ada di daftar.':'Versi terbaru sudah dimuat.';
      }else st.err=galat;
      renderLap();return;
    }
    if(act==='gagalkeluarbatal'){
      st.gagalKeluarTanya=null;
      if(st.draf&&st.draf._errSimpan)st.err=st.draf._errSimpan;
      renderLap();return;
    }
    if(act==='gagalkeluarya'){
      st.gagalKeluarTanya=null;
      const curDraf=st.draf,curOwner=_pemilik,sesi=_sesiAkun;
      if(curDraf&&validOwner(curOwner)&&!curDraf._dihapus&&!_dihapusIds.has(curDraf.id)){
        curDraf._simpanGagal=true;
        _drafPool.set(curDraf.id,curDraf);
      }
      const raw=await dbSemuaDraf(curOwner).catch(()=>[]);
      if(_sesiAkun!==sesi)return;
      st.daftar=satukanDaftar(raw,curOwner);
      _ketBarisWarn={};_fotoLebih={};
      bersihkanThumbUrls();
      st.draf=null;st.layar='menu';
      st.info='Draf belum tersimpan ke HP. Hapus draf lama jika ruang penuh, lalu simpan ulang.';
      renderLap();root.scrollTop=0;return;
    }
    if(act==='gagaltutupya'){
      st.gagalKeluarTanya=null;
      tutupLaporan(true);return;
    }
    if(act==='kemenu'){
      _buatJobId++;
      st.busy=false;st.busyMsg='';st.hasil=null;st.pratinjauIdx=null;st.hapusTanya=null;st.buatTanya=false;st.gagalKeluarTanya=null;
      const curDraf=st.draf,curOwner=_pemilik,sesiKerja=_sesiAkun;
      clearTimeout(_saveTimer);_saveTimer=null;
      if(curDraf&&!curDraf._dihapus&&!_dihapusIds.has(curDraf.id)&&(drafAdaIsi(curDraf)||curDraf._tersimpan)&&(curDraf._kotor||curDraf._simpanGagal||!curDraf._tersimpan)){
        try{
          const saved=await lacakSimpan(dbSimpanDraf(curDraf,curOwner));
          if(_sesiAkun!==sesiKerja)return;
          if(saved){st.simpanStatus='Draf tersimpan'}
        }catch(err){
          if(_sesiAkun!==sesiKerja)return;
          curDraf._simpanGagal=true;
          const msg=pesanGalatSimpan(err);
          curDraf._errSimpan=msg;
          st.simpanStatus='Gagal simpan';
          st.err=msg;
          st.gagalKeluarTanya='kemenu';
          st.layar='form';
          renderLap();root.scrollTop=0;return;
        }
      }else if(curDraf&&!curDraf._tersimpan&&!_busyFoto[curDraf.id]){
        _drafPool.delete(curDraf.id);
      }
      if(_sesiAkun!==sesiKerja)return;
      const raw=await dbSemuaDraf(curOwner).catch(()=>null);
      if(_sesiAkun!==sesiKerja)return;
      if(raw)st.daftar=satukanDaftar(raw,curOwner);
      _ketBarisWarn={};_fotoLebih={};
      bersihkanThumbUrls();
      st.draf=null;st.layar='menu';
      renderLap();root.scrollTop=0;return;
    }
    if(act==='baru'){
      _buatJobId++;st.busy=false;st.busyMsg='';st.buatTanya=false;st.gagalKeluarTanya=null;st.sisaFotoInfo='';_ketBarisWarn={};_fotoLebih={};_fotoLebih={};
      bersihkanThumbUrls();
      st.draf=kosongkanDrafBaru(btn.dataset.v);
      st.hasil=null;st.layar='form';st.simpanStatus='Belum disimpan';
      /* Tidak langsung menyimpan draf kosong ke IndexedDB */
      renderLap();root.scrollTop=0;return;
    }
    if(act==='bukadraf'||act==='bukajadi'){
      const id=btn.dataset.id;
      if(_dihapusIds.has(id))return;
      const sesiBuka=_sesiAkun,jobBuka=_buatJobId,segar=await dbSemuaDraf(_pemilik).catch(()=>null);
      if(_sesiAkun!==sesiBuka||_buatJobId!==jobBuka||!st.open||st.layar==='form')return;
      if(segar){st.draf=null;st.daftar=satukanDaftar(segar,_pemilik)}
      const poolObj=_drafPool.get(id);
      const found=(poolObj&&poolObj.owner===_pemilik&&!poolObj._dihapus)?poolObj:st.daftar.find(x=>x.id===id&&x.owner===_pemilik&&!x._dihapus);
      if(!found){st.draf=null;st.hasil=null;st.layar='menu';st.err='Laporan ini sudah dihapus di jendela lain.';renderLap();return}
      _drafPool.set(found.id,found);
      if(act==='bukajadi'&&sudahJadi(found)){st.sisaFotoInfo='';_ketBarisWarn={};_fotoLebih={};bukaHasil(found);return}
      _buatJobId++;st.busy=false;st.busyMsg='';st.buatTanya=false;st.gagalKeluarTanya=null;st.sisaFotoInfo='';_ketBarisWarn={};_fotoLebih={};_fotoLebih={};
      bersihkanThumbUrls();
      st.draf=found;st.hasil=null;st.layar='form';
      st.simpanStatus=found._simpanGagal?'Gagal simpan':(found._tersimpan?'Draf tersimpan':'Belum disimpan');
      if(found._simpanGagal&&found._errSimpan)st.err=found._errSimpan;
      renderLap();root.scrollTop=0;return;
    }
    if(act==='ubah'&&st.draf){
      const dariMenu=st.layar==='hasil',d=st.draf;
      _buatJobId++;st.busy=false;st.busyMsg='';st.hasil=null;st.pratinjauIdx=null;st.layar='form';
      if(dariMenu){_ketBarisWarn={};_fotoLebih={};st.simpanStatus=d._simpanGagal?'Gagal simpan':(d._tersimpan?'Draf tersimpan':'Belum disimpan')}
      renderLap();
      if(dariMenu)root.scrollTop=0;
      return;
    }
    if(act==='hapustanya'){st.hapusTanya=btn.dataset.id;renderLap();return}
    if(act==='hapusbatal'){st.hapusTanya=null;renderLap();return}
    if(act==='hapusya'){
      const delId=btn.dataset.id;
      const obj=_drafPool.get(delId);
      const adaFotoAktif=!!_busyFoto[delId];
      _dihapusIds.add(delId);
      if(obj)obj._dihapus=true;
      _drafPool.delete(delId);
      delete _busyFoto[delId];
      try{
        await dbHapusDraf(delId,_pemilik);
        const raw=await dbSemuaDraf(_pemilik);
        st.daftar=satukanDaftar(raw,_pemilik);
        st.hapusTanya=null;
        st.info=adaFotoAktif?'Laporan dihapus dan proses fotonya dihentikan.':'Laporan dihapus dari HP ini.';
        if(_hasilTerakhir&&_hasilTerakhir.drafId===delId)_hasilTerakhir=null;
      }catch(err){
        _dihapusIds.delete(delId);
        if(obj){obj._dihapus=false;_drafPool.set(delId,obj)}
        st.err='Gagal menghapus laporan.';
      }
      renderLap();return;
    }
    if(act==='hapusfoto'&&st.draf){
      const arr=st.draf.kotak[btn.dataset.k].foto;
      const id=btn.dataset.id;
      st.draf.kotak[btn.dataset.k].foto=arr.filter(x=>x.id!==id);
      delete _fotoLebih[btn.dataset.k];
      st.draf._kotor=true;st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      st.buatTanya=false;
      if(st.thumbUrls[id]){try{URL.revokeObjectURL(st.thumbUrls[id])}catch(e){}delete st.thumbUrls[id]}
      jadwalSimpan(true);renderLap();return;
    }
    if((act==='tambahpoin'||act==='tambahbahaya')&&st.draf){
      const poin=act==='tambahpoin',arr=poin?st.draf.poin:st.draf.bahaya;
      if(arr.length<MAKS[poin?'poin':'bahaya'])arr.push(poin?'':{a:'',b:''});
      renderLap();
      const el=root.querySelector(`[data-lap-inp="${poin?`poin.${arr.length-1}`:`bahaya.${arr.length-1}.a`}"]`);
      if(el)el.focus();
      return;
    }
    if(act==='gaya'&&st.draf){
      st.draf.gayaSesudah=btn.dataset.v;
      st.draf._kotor=true;st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      jadwalSimpan(true);renderLap();return;
    }
    if(act==='tema'&&st.draf){
      const tema=gayaDari(btn.dataset.v).id;
      st.draf.tema=st.temaAkhir=tema;
      st.draf._kotor=true;st.draf._versiEdit=(st.draf._versiEdit||0)+1;
      dbSimpanSetelan(_pemilik,gayaKey(_pemilik),{tema}).catch(()=>{}); /* hanya bawaan laporan berikutnya */
      jadwalSimpan(true);renderLap();return;
    }
    if(act==='logobuka'){st.logoBuka=!st.logoBuka;renderLap();return}
    if(act==='logokantor'){
      const sesi=_sesiAkun,asal=st.draf,jobId=_buatJobId;
      st.busy=true;st.busyMsg='Memasang logo kantor…';renderLap();
      for(const slot of Object.keys(st.logoSendiri)){
        try{await dbSimpanLogo(_pemilik,null,slot)}
        catch(err){if(_sesiAkun===sesi)st.err=pesanGalatSimpan(err);break}
        if(_sesiAkun!==sesi)return;
        const sisa={...st.logoSendiri};delete sisa[slot];
        st.logoSendiri=sisa;_logoSendiriKe++;pasangLogo();
        logoDrafBerubah(asal);
      }
      if(_sesiAkun!==sesi)return;
      if(_buatJobId===jobId){st.busy=false;st.busyMsg=''}
      renderLap();
      return;
    }
    if(act==='hapuslogo'){
      const slot=btn.dataset.v,sesi=_sesiAkun,asal=st.draf,jobId=_buatJobId;
      st.busy=true;st.busyMsg='Menghapus logo…';renderLap();
      try{
        await dbSimpanLogo(_pemilik,null,slot);
        if(_sesiAkun!==sesi)return;
        const sisa={...st.logoSendiri};delete sisa[slot];
        st.logoSendiri=sisa;_logoSendiriKe++;pasangLogo();
        logoDrafBerubah(asal);
      }catch(err){
        if(_sesiAkun!==sesi)return;
        st.err=pesanGalatSimpan(err); /* logo tetap tampil karena memang belum terhapus */
      }
      if(_buatJobId===jobId){st.busy=false;st.busyMsg=''}
      renderLap();
      return;
    }
    if(act==='buatbatal'){st.buatTanya=false;renderLap();return}
    if((act==='buat'||act==='buatya')&&st.draf){
      const kurang=isianKurang(st.draf);
      if(kurang.length){st.err=teksKurang(kurang);renderLap();return}
      const tanpaFoto=kotakKetTanpaFoto(st.draf);
      if(act==='buat'&&tanpaFoto.length){
        st.buatTanya=true;renderLap();
        const b=document.querySelector('[data-lap="buatya"]');
        if(b&&b.scrollIntoView)b.scrollIntoView({block:'nearest'});
        return;
      }
      st.buatTanya=false;
      const jobId=++_buatJobId;
      const targetId=st.draf.id,targetOwner=_pemilik,sesiKerja=_sesiAkun;
      /* Salinan lepas dari layar dan sidiknya diambil sebelum pembuatan dimulai */
      const drafSnap=snapshotDraf(st.draf),sidik=sidikDraf(drafSnap);
      const masihCocok=()=>_sesiAkun===sesiKerja&&st.open&&st.layar==='form'&&st.draf&&st.draf.id===targetId&&jobId===_buatJobId;

      st.busy=true;st.busyMsg='Menyiapkan laporan…';st.err='';renderLap();
      try{
        try{
          const saved=await lacakSimpan(dbSimpanDraf(st.draf,targetOwner));
          if(saved&&masihCocok())st.simpanStatus='Draf tersimpan';
        }catch(saveErr){
          st.draf._simpanGagal=true;
          const msg=pesanGalatSimpan(saveErr);
          st.draf._errSimpan=msg;
          if(masihCocok()){st.simpanStatus='Gagal simpan';updateStatusBadge();tampilGalatDiTempat(msg)}
          if(saveErr&&saveErr.bentrok){
            /* Isi di jendela lain lebih baru: jangan membuat laporan dari isi lama */
            if(masihCocok()){st.busy=false;st.busyMsg='';st.err='';renderLap();root.scrollTop=0}
            return;
          }
        }
        if(!st.kantor.versi&&st.kantor.status!=='tidakada'&&LOGO_DEF.some(l=>!st.logo[l.slot])&&navigator.onLine!==false){
          /* Logo kantor belum pernah terambil: beri kesempatan sebentar, jangan menahan laporan */
          st.busyMsg='Mengambil logo kantor…';renderLap();
          await Promise.race([ambilLogoKantor(),new Promise(r=>setTimeout(r,6000))]);
          if(!masihCocok())return;
        }
        const logoSnap=st.logo,logoKe=_logoSendiriKe;
        const paket=await buatLaporanPaket(drafSnap,logoSnap,msg=>{
          if(!masihCocok())return;
          st.busyMsg=msg;renderLap();
        });
        if(!masihCocok())return; /* user sudah pindah draf / keluar: buang hasil lama, jangan tertukar */
        const d=st.draf;
        if(sidikDraf(d)!==sidik||_logoSendiriKe!==logoKe)throw new Error('Isi laporan berubah saat dibuat. Tekan Buat laporan sekali lagi.');
        const lama=d.jadi||null;
        paket.sidik=sidik;paket.pada=Date.now();paket.tanpaLogo=!Object.keys(logoSnap).length;
        d.jadi={sidik,pada:paket.pada,logo:logoSnap};
        try{
          const saved=await lacakSimpan(dbSimpanDraf(d,targetOwner));
          if(!saved)throw new Error('Laporan ini sudah dihapus.');
          if(masihCocok())st.simpanStatus='Draf tersimpan';
        }catch(saveErr){
          /* Catatan lama di HP tidak tersentuh; laporan tetap Draf, tetapi hasilnya boleh langsung dibagikan */
          d.jadi=lama;d._simpanGagal=true;d._errSimpan=pesanGalatSimpan(saveErr);
          if(saveErr&&saveErr.bentrok){
            if(masihCocok()){st.simpanStatus='Gagal simpan';st.err='';st.busy=false;st.busyMsg='';renderLap();root.scrollTop=0}
            return;
          }
          if(masihCocok()){st.simpanStatus='Gagal simpan';st.err=`Laporan jadi dan bisa dibagikan sekarang, tetapi belum tercatat di HP. ${d._errSimpan}`}
        }
        if(!masihCocok())return;
        if(d.jadi&&d.jadi.pada===paket.pada)_hasilTerakhir=paket;
        st.hasil=paket;
        st.pratinjauIdx=null;
      }catch(err){
        if(!masihCocok())return;
        st.err=err&&err.message?err.message:'Gagal membuat laporan. Isian dan foto kamu tetap tersimpan.';
      }
      if(!masihCocok())return;
      st.busy=false;st.busyMsg='';renderLap();return;
    }
    if(act==='hasiltutup'){tutupHasil();return}
    if(act==='zoom'){st.pratinjauIdx=+btn.dataset.idx;renderLap();return}
    if(act==='zoomtutup'){st.pratinjauIdx=null;renderLap();return}
    if(['bagikan','simpanpdf','simpanppt'].includes(act)&&!hasilBerlaku())return;
    if(act==='bagikan'){bagikanHasil();return}
    if(act==='simpanpdf'&&st.hasil){unduhBlob(st.hasil.pdfBlob,st.hasil.pdfName);st.info='PDF disimpan.';renderLap();return}
    if(act==='simpanppt'&&st.hasil){unduhBlob(st.hasil.pptxBlob,st.hasil.pptxName);st.info='PPTX disimpan.';renderLap();return}
  });
}

/* Ketikan terakhir yang belum sempat tersimpan (jeda 0,3 detik) langsung ditulis ke catatan pemiliknya sendiri */
function simpanSisaKetikan(){
  const d=st.draf,ow=_pemilik;
  if(!d||!d._kotor||d._bentrok||d.owner!==ow||!validOwner(ow)||d._dihapus||_dihapusIds.has(d.id)||!(drafAdaIsi(d)||d._tersimpan))return;
  clearTimeout(_saveTimer);_saveTimer=null;
  lacakSimpan(dbSimpanDraf(d,ow)).catch(e=>{d._simpanGagal=true;d._errSimpan=pesanGalatSimpan(e)});
}

function hentikanSemuaUntukAkun(){
  simpanSisaKetikan();
  clearTimeout(_saveTimer);_saveTimer=null;
  catatSemuaFotoJobTerhenti();
  _sesiAkun++;
  _buatJobId++;
  _hasilTerakhir=null;
  _kantorProm=null;
  Object.keys(_busyFoto).forEach(k=>delete _busyFoto[k]);
  _drafPool.clear();
  _dihapusIds.clear();
  _ketBarisWarn={};_fotoLebih={};
  st.temaAkhir='A';
  st.open=false;st.layar='menu';st.draf=null;st.daftar=[];kosongkanLogo();
  st.busy=false;st.busyMsg='';st.err='';st.info='';st.sisaFotoInfo='';st.hasil=null;st.hapusTanya=null;st.gagalKeluarTanya=null;st.pratinjauIdx=null;st.buatTanya=false;
  bersihkanThumbUrls();
  renderLap();
}

async function bukaLaporan(opts){
  const ow=opts&&validOwner(opts.owner)?opts.owner:'';
  if(!ow){hentikanSemuaUntukAkun();_pemilik='';return}
  const gantiPemilik=!!(_pemilik&&ow!==_pemilik);
  if(gantiPemilik){
    hentikanSemuaUntukAkun();
  }else if(st.draf){
    const d=st.draf,adaTimer=!!_saveTimer;
    clearTimeout(_saveTimer);_saveTimer=null;
    if((adaTimer||d._kotor)&&!d._dihapus&&!_dihapusIds.has(d.id)&&(drafAdaIsi(d)||d._tersimpan)){
      simpanDrafLatar(d,_pemilik,_sesiAkun);
    }
  }
  _pemilik=ow;
  /* v78 Q2: orang tanpa shift (Tim Harian/Camp/UTL 50) -> kolom Shift kosong, diisi sendiri */
  if(opts&&opts.shift)_profilShift=bersihTeks(opts.shift,false);else if(opts&&opts.tanpaShift)_profilShift='';

  const sesiKerja=_sesiAkun;
  bersihkanThumbUrls();
  _ketBarisWarn={};
  const sisaTerhenti=ambilFotoTerhenti(ow,true);
  st.open=true;st.layar='menu';st.draf=null;st.daftar=[];kosongkanLogo();
  st.busy=false;st.busyMsg='';st.err='';st.info='';
  st.sisaFotoInfo=sisaTerhenti>0?`Ada ${sisaTerhenti} foto sebelumnya yang belum sempat masuk karena sesi berakhir.`:'';
  st.hasil=null;st.hapusTanya=null;st.gagalKeluarTanya=null;st.pratinjauIdx=null;st.buatTanya=false;
  renderLap();
  try{
    await tungguSimpanAktif();
    if(_sesiAkun!==sesiKerja||!st.open)return;
    const [daftar,logo,gaya,kantor]=await Promise.all([dbSemuaDraf(ow),dbSemuaLogo(ow),dbAmbilSetelan(ow,gayaKey(ow)),dbAmbilSetelan(ow,kantorKey(ow))]);
    if(_sesiAkun!==sesiKerja||!st.open)return;
    st.daftar=satukanDaftar(daftar,ow);
    st.logoSendiri=logo;
    if(kantor&&kantor.versi&&!st.kantor.versi)st.kantor={versi:kantor.versi,isi:kantor.isi||{},status:''};
    st.temaAkhir=gayaDari(gaya&&gaya.tema).id;
    pasangLogo();
    ambilLogoKantor(); /* di latar, tidak menahan layar */
  }catch(e){
    if(_sesiAkun!==sesiKerja||!st.open)return;
    st.err=pesanGalatSimpan(e);
  }
  renderLap();
}

function tutupLaporan(lewatiFlush=false){
  const d=st.draf,ow=_pemilik,sesi=_sesiAkun;
  const adaTimer=!!_saveTimer;
  clearTimeout(_saveTimer);_saveTimer=null;
  if(!lewatiFlush&&d&&validOwner(ow)&&!d._dihapus&&!_dihapusIds.has(d.id)&&(adaTimer||d._kotor)&&(drafAdaIsi(d)||d._tersimpan)){
    simpanDrafLatar(d,ow,sesi);
  }else if(d&&!d._tersimpan&&!drafAdaIsi(d)&&!_busyFoto[d.id]){
    _drafPool.delete(d.id);
  }
  _buatJobId++;
  _hasilTerakhir=null;
  st.open=false;st.layar='menu';st.draf=null;st.daftar=[];kosongkanLogo();
  st.busy=false;st.busyMsg='';st.err='';st.info='';st.sisaFotoInfo='';st.hasil=null;st.hapusTanya=null;st.gagalKeluarTanya=null;st.pratinjauIdx=null;st.buatTanya=false;
  _ketBarisWarn={};_fotoLebih={};
  bersihkanThumbUrls();
  renderLap();
}

/* Dipanggil dari render() di index.html: tutup otomatis saat keluar paksa (!owner) atau saat akun berganti */
function sinkronPemilik(owner){
  const ow=validOwner(owner)?owner:'';
  if(!ow||(_pemilik&&ow!==_pemilik)){
    if(_pemilik||st.open||st.draf||st.daftar.length||Object.keys(st.logoSendiri).length||_drafPool.size||Object.keys(_busyFoto).length||_fotoJobs.size){
      hentikanSemuaUntukAkun();
    }
    _pemilik=ow;
  }
}

document.addEventListener('keydown',e=>{
  if(!st.open||e.key!=='Escape')return;
  e.preventDefault();
  if(st.pratinjauIdx!=null){st.pratinjauIdx=null;renderLap();return}
  if(st.hasil||st.layar==='hasil'){tutupHasil();return}
  if(st.layar==='form'&&st.draf&&(st.draf._simpanGagal||st.simpanStatus==='Gagal simpan')){
    st.gagalKeluarTanya='tutup';
    st.err=st.draf._errSimpan||pesanGalatSimpan();
    renderLap();
    const root=document.getElementById('lap-root');
    if(root)root.scrollTop=0;
    return;
  }
  tutupLaporan();
});

if(typeof window!=='undefined'&&window.addEventListener){
  window.addEventListener('pagehide',catatSemuaFotoJobTerhenti);
  window.addEventListener('pagehide',simpanSisaKetikan);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')simpanSisaKetikan()});
}

window.BereguLaporan={
  buka:bukaLaporan,
  tutup:tutupLaporan,
  sinkron:sinkronPemilik,
  _api:{GAYA,sudahJadi,sidikDraf,bersihTeks,bungkusUtuh,muatTeks,lamaWaktu,isianKurang,drafAdaIsi,kotakKetTanpaFoto,batasiKetBaris,prosesFotoFile,susunSlide,buatLaporanPaket,susunFoto,pecahFoto,dbSemuaDraf,dbSimpanDraf,dbHapusDraf,dbAmbilLogo,dbSimpanLogo,sumberLogo}
};
})();
