// Isi dua nilai ini dari Supabase > Project Settings > API.
// Pakai kunci "anon" atau "publishable". Jangan pernah menaruh kunci "service_role" atau "secret" di sini.
window.SHIFT_CONFIG = {
  supabaseUrl: "https://smsonegtbtthjbbgnhtg.supabase.co",
  supabaseAnonKey: "sb_publishable_WPFRigQ8jzW6RUWpDewDFQ_wVX3UaP0",
  // Alamat buatan untuk login nomor + PIN. Tidak ada email yang dikirim selama "Confirm email" dimatikan.
  emailDomain: "shift-pilot.test",
  // Kunci publik notifikasi HP (boleh terlihat publik)
  vapidPublicKey: "BNhfe6PhwJOAI5vgjlTmre1BbSvHnBEYVC-JFT7_a9p2js9vqMY7Q1pFk6tk2pc-BKrcwfkWHkA6zNr6PzVUeaE"
};
