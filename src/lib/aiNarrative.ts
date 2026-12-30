export type AiNarrativeKind =
  | 'pengumuman'
  | 'raport_catatan'
  | 'setoran_catatan'
  | 'absensi_materi'
  | 'mapel_keterangan'
  | 'kalender_keterangan'
  | 'komponen_keterangan'
  | 'payroll_catatan'
  | 'kas_keterangan'
  | 'settings_tagline'
  | 'laporan_ringkasan';

export interface GenerateNarrativeParams {
  prompt?: string;
  kind?: AiNarrativeKind;
  context?: Record<string, string | number | boolean | undefined | null>;
  hint?: string;
}

export interface GenerateNarrativeResult {
  text: string;
  source: 'ai' | 'local';
}

const API_TIMEOUT_MS = 4000;
const rotationIndex = new Map<string, number>();

function pickVariant(key: string, options: string[]): string {
  if (options.length === 0) return '';
  const prev = rotationIndex.get(key) ?? Math.floor(Math.random() * options.length);
  const next = (prev + 1) % options.length;
  rotationIndex.set(key, next);
  return options[next];
}

function str(val: string | number | boolean | undefined | null, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  const cleaned = String(val).replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

function num(val: string | number | boolean | undefined | null, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const parsed = Number(String(val ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function appendHint(base: string, hint?: string): string {
  const clean = str(hint);
  if (!clean || base.toLowerCase().includes(clean.toLowerCase())) return base;
  const normalized = clean.replace(/[.!?]+$/, '');
  return `${base.replace(/\s+$/, '')} Catatan tambahan: ${normalized}.`;
}

function buildPengumumanLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const tpq = str(ctx.namaTpq, 'Lembaga TPQ');
  const judul = str(ctx.judul, 'Informasi Kegiatan Pembelajaran');
  const kategori = str(ctx.kategori, 'Info').toLowerCase();
  const tanggal = str(ctx.tanggal);
  const tglPart = tanggal ? ` (disampaikan pada ${tanggal})` : '';
  const hintClean = str(hint);

  let bodyOptions: string[] = [];

  if (kategori.includes('libur')) {
    bodyOptions = [
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nDengan hormat kami sampaikan kepada seluruh Ustadz/Ustadzah serta Wali Santri ${tpq} terkait ${judul}${tglPart}. Selama masa libur berlangsung, kami berharap orang tua tetap membimbing ananda untuk menjaga murajaah hafalan dan adab harian di rumah. Jadwal kegiatan belajar mengajar akan kembali berjalan seperti biasa sesuai pemberitahuan selanjutnya.${hintClean ? `\n\n${hintClean}` : ''}\n\nAtas perhatian dan kerja samanya kami ucapkan Jazakumullahu Khairan Katsiran. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nSehubungan dengan agenda ${judul}, kami informasikan kepada segenap Wali Santri ${tpq} bahwa kegiatan pembelajaran tatap muka diliburkan sementara waktu${tglPart}. Mohon dukungan Bapak/Ibu untuk senantiasa mendampingi ananda menjaga bacaan Al-Qur'an di rumah agar kebiasaan baik tetap terjaga.${hintClean ? `\n\nKeterangan tambahan: ${hintClean}` : ''}\n\nDemikian pemberitahuan ini disampaikan. Terima kasih atas pengertian dan sinergi yang baik. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
    ];
  } else if (kategori.includes('ujian')) {
    bodyOptions = [
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nKami informasikan kepada seluruh santri dan Wali Santri ${tpq} mengenai pelaksanaan ${judul}${tglPart}. Kami mengimbau Bapak/Ibu untuk mendampingi ananda mempersiapkan hafalan, kelancaran tajwid, serta menjaga kesehatan dan kedisiplinan hadir tepat waktu.${hintClean ? `\n\nInformasi tambahan: ${hintClean}` : ''}\n\nSemoga Allah Subhanahu wa Ta'ala memberikan kemudahan, ketenangan, dan hasil terbaik bagi seluruh santri. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nDalam rangka evaluasi capaian belajar santri ${tpq}, akan diselenggarakan ${judul}${tglPart}. Dimohon kepada Wali Santri untuk membantu mengulang kembali materi bacaan dan hafalan di rumah serta memastikan kehadiran ananda sesuai jadwal yang telah ditetapkan.${hintClean ? `\n\n${hintClean}` : ''}\n\nJazakumullahu Khairan Katsiran atas doa dan dukungan Bapak/Ibu sekalian. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
    ];
  } else if (kategori.includes('keuangan')) {
    bodyOptions = [
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nDengan penuh rasa hormat kami sampaikan pemberitahuan kepada Wali Santri ${tpq} perihal ${judul}${tglPart}. Dukungan administrasi Bapak/Ibu sangat berarti dalam menunjang kelancaran operasional pendidikan Al-Qur'an dan kesejahteraan para pengajar. Pembayaran dapat dilakukan secara tunai maupun transfer resmi melalui lembaga.${hintClean ? `\n\n${hintClean}` : ''}\n\nAtas partisipasi dan amanahnya kami haturkan Jazakumullahu Khairan Katsiran. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nMengingatkan dengan penuh kelembutan kepada seluruh Wali Santri ${tpq} terkait ${judul}${tglPart}. Apabila telah menyelesaikan administrasi atau memiliki pertanyaan lebih lanjut, silakan berkoordinasi dengan bagian administrasi lembaga.${hintClean ? `\n\nCatatan: ${hintClean}` : ''}\n\nSemoga Allah memberkahi rezeki dan langkah kita semua dalam mendukung pendidikan generasi Qur'ani. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
    ];
  } else if (kategori.includes('kegiatan')) {
    bodyOptions = [
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nDengan penuh rasa syukur kami mengundang seluruh santri dan keluarga besar ${tpq} untuk berpartisipasi dalam ${judul}${tglPart}. Kegiatan ini bertujuan mempererat ukhuwah Islamiyah sekaligus menumbuhkan semangat mencintai Al-Qur'an di kalangan santri. Mohon hadir tepat waktu dengan mengenakan busana muslim/muslimah yang rapi.${hintClean ? `\n\n${hintClean}` : ''}\n\nAtas kehadiran dan dukungannya kami ucapkan Jazakumullahu Khairan Katsiran. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nAlhamdulillah, ${tpq} akan menyelenggarakan agenda ${judul}${tglPart}. Besar harapan kami agar seluruh santri dapat mengikuti kegiatan ini dengan tertib dan penuh antusiasme dengan pendampingan Wali Santri.${hintClean ? `\n\nRincian tambahan: ${hintClean}` : ''}\n\nSemoga Allah menjadikan agenda ini membawa keberkahan dan manfaat bagi seluruh peserta. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
    ];
  } else {
    bodyOptions = [
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nDengan hormat kami sampaikan informasi resmi dari ${tpq} terkait ${judul}${tglPart}. Kami mengimbau seluruh Ustadz/Ustadzah dan Wali Santri untuk mencermati informasi ini demi kelancaran bersama dalam mendampingi proses belajar Al-Qur'an ananda.${hintClean ? `\n\n${hintClean}` : ''}\n\nApabila terdapat hal yang perlu ditanyakan, silakan menghubungi pengurus lembaga. Jazakumullahu Khairan Katsiran. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nKami mengucapkan terima kasih atas sinergi Bapak/Ibu Wali Santri bersama ${tpq}. Melalui pengumuman ini kami menyampaikan perihal ${judul}${tglPart} agar dapat menjadi perhatian bersama dalam pelaksanaan kegiatan belajar mengajar.${hintClean ? `\n\nPoin penting: ${hintClean}` : ''}\n\nSemoga Allah senantiasa memudahkan langkah kita dalam mendidik generasi Qur'ani yang berakhlak mulia. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
    ];
  }

  return pickVariant(`pengumuman:${kategori}`, bodyOptions);
}

function buildRaportLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const santri = str(ctx.namaSantri, 'ananda');
  const tpq = str(ctx.namaTpq, 'TPQ');
  const semester = str(ctx.semester);
  const semPart = semester ? ` pada semester ${semester}` : ' pada semester ini';
  const avgHarian = num(ctx.rataSetoranHarian, 0);
  const uBulan = num(ctx.ujianBulanan, 0);
  const uSem = num(ctx.ujianSemester, 0);
  const sikap = num(ctx.nilaiSikap, 0);
  const hadir = num(ctx.hadir, 0);
  const alfa = num(ctx.alfa, 0);
  const statusLulus = str(ctx.statusKelulusan).toLowerCase();

  const scoreCandidates = [avgHarian, uBulan, uSem].filter((v) => v > 0);
  const overall =
    scoreCandidates.length > 0
      ? Math.round(scoreCandidates.reduce((a, b) => a + b, 0) / scoreCandidates.length)
      : 80;

  let opening = '';
  if (overall >= 90) {
    opening = pickVariant('raport_hi', [
      `Alhamdulillah, ananda ${santri} menunjukkan capaian pembelajaran yang sangat membanggakan${semPart} dengan penguasaan bacaan dan hafalan yang istimewa`,
      `MasyaAllah, prestasi belajar ananda ${santri}${semPart} sangat gemilang dan konsisten dengan nilai evaluasi yang unggul`,
      `Alhamdulillah, ananda ${santri} berhasil menyelesaikan target pembelajaran${semPart} dengan hasil sangat memuaskan dan penuh kesungguhan`,
    ]);
  } else if (overall >= 80) {
    opening = pickVariant('raport_good', [
      `Alhamdulillah, ananda ${santri} menunjukkan perkembangan belajar yang baik dan stabil${semPart}`,
      `Perkembangan bacaan dan hafalan ananda ${santri}${semPart} berjalan dengan baik serta menunjukkan kemajuan yang positif`,
      `Alhamdulillah, ananda ${santri} aktif mengikuti kegiatan belajar di ${tpq}${semPart} dengan capaian yang baik`,
    ]);
  } else {
    opening = pickVariant('raport_grow', [
      `Ananda ${santri} terus menunjukkan semangat belajar yang baik${semPart} dan memiliki potensi besar untuk berkembang lebih optimal`,
      `Selama proses pembelajaran${semPart}, ananda ${santri} berusaha mengikuti bimbingan dengan tekun meskipun masih memerlukan latihan yang lebih rutin`,
    ]);
  }

  let attPart = '.';
  if (hadir > 0 && alfa === 0) {
    attPart = ', didukung oleh tingkat kedisiplinan kehadiran yang sangat terjaga.';
  } else if (hadir > 0 && alfa > 0) {
    attPart = '. Diharapkan kehadiran dapat semakin ditingkatkan agar perkembangan hafalan semakin terjaga.';
  } else {
    attPart = '.';
  }

  let sikapPart = '';
  if (sikap >= 88) {
    sikapPart = ' Adab dan akhlaknya kepada guru maupun sesama teman patut diapresiasi serta dipertahankan.';
  } else if (sikap > 0) {
    sikapPart = ' Pembinaan adab, kerapian, dan fokus saat menyimak pelajaran diharapkan terus diperkuat bersama.';
  }

  let closing = '';
  if (statusLulus.includes('lulus')) {
    closing = pickVariant('raport_lulus', [
      ` Selamat atas kelulusannya; semoga ilmu Al-Qur'an yang diraih menjadi cahaya keberkahan serta terus dijaga melalui murajaah harian di rumah.`,
      ` Alhamdulillah ananda dinyatakan lulus; teruslah istiqomah mencintai dan mengamalkan Al-Qur'an dalam kehidupan sehari-hari.`,
    ]);
  } else if (statusLulus.includes('bimbingan') || statusLulus.includes('ulang')) {
    closing = pickVariant('raport_bimbing', [
      ` Kami mengajak Bapak/Ibu Wali Santri untuk bersama-sama mendampingi latihan membaca dan murajaah secara bertahap agar capaian ananda semakin meningkat.`,
      ` Dengan pendampingan rutin di rumah dan kesabaran belajar, insyaAllah ananda akan segera meraih hasil yang lebih baik pada evaluasi berikutnya.`,
    ]);
  } else {
    closing = pickVariant('raport_proses', [
      ` Mohon dukungan orang tua untuk menjaga rutinitas murajaah di rumah agar capaian ananda semakin istiqomah dan berkembang. Semoga Allah meridhoi langkah belajarnya.`,
      ` Teruslah bersemangat dalam belajar Al-Qur'an dan menjaga konsistensi latihan harian bersama keluarga di rumah. Barakallahu fiikum.`,
    ]);
  }

  return appendHint(`${opening}${attPart}${sikapPart}${closing}`, hint);
}

function buildSetoranLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const santri = str(ctx.santri, 'ananda');
  const kategori = str(ctx.kategori, 'Ziyadah');
  const surat = str(ctx.suratAtauJilid, 'bacaan yang disetorkan');
  const ayat = str(ctx.ayatAtauHalaman);
  const k = num(ctx.nilaiKelancaran, 85);
  const t = num(ctx.nilaiTajwid, 85);
  const m = num(ctx.nilaiMakhraj, 85);
  const avg = num(ctx.rataRata, Math.round((k + t + m) / 3));
  const loc = ayat ? `${surat} (${ayat})` : surat;

  const weakest =
    k <= t && k <= m ? 'kelancaran hafalan' : t <= k && t <= m ? 'ketepatan hukum tajwid' : 'kefasihan makhraj huruf';

  let options: string[] = [];
  if (avg >= 90) {
    options = [
      `MasyaAllah, setoran ${kategori.toLowerCase()} ${loc} oleh ${santri} sangat lancar, tartil, dan memenuhi kaidah tajwid dengan baik; terus pertahankan.`,
      `Alhamdulillah, bacaan ${loc} ananda ${santri} sangat fasih dengan makhraj yang jelas dan nilai istimewa; siap melanjutkan ke materi berikutnya.`,
      `Capaian ${kategori.toLowerCase()} ${loc} sangat memuaskan dan penuh ketelitian; semoga istiqomah menjaga murajaah di rumah.`,
    ];
  } else if (avg >= 80) {
    options = [
      `Alhamdulillah, setoran ${kategori.toLowerCase()} ${loc} berjalan lancar dan baik; mohon perkuat latihan pada aspek ${weakest} agar lebih sempurna.`,
      `Bacaan ${loc} oleh ${santri} sudah baik dan cukup tartil; tetap jaga pengulangan mandiri terutama pada bagian ${weakest}.`,
      `Perkembangan setoran ${kategori.toLowerCase()} ${loc} sangat positif; tingkatkan sedikit ketelitian pada ${weakest} saat murajaah di rumah.`,
    ];
  } else {
    options = [
      `Ananda ${santri} telah berusaha dengan baik pada setoran ${loc}; disarankan mengulang perlahan bersama orang tua dengan fokus pada ${weakest}.`,
      `Setoran ${kategori.toLowerCase()} ${loc} cukup baik dan masih perlu pendampingan rutin pada ${weakest} agar bacaan semakin lancar dan mantap.`,
    ];
  }

  return appendHint(pickVariant(`setoran:${avg >= 90 ? 'hi' : avg >= 80 ? 'mid' : 'low'}`, options), hint);
}

function buildAbsensiMateriLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const kelas = str(ctx.kelas, 'kelas TPQ');
  const tingkat = str(ctx.tingkat);
  const sesi = num(ctx.jumlahSesi, 1);
  const jenis = str(ctx.jenisPertemuan).toLowerCase();
  const diganti = str(ctx.menggantikan);
  const cleanHint = str(hint);

  if (cleanHint) {
    return pickVariant('abs_hint', [
      `Pembelajaran ${sesi} sesi di ${kelas}: ${cleanHint.replace(/[.]+$/, '')}${jenis.includes('badal') && diganti ? ` (badal menggantikan ${diganti})` : ''}.`,
      `Pelaksanaan KBM ${kelas} berfokus pada ${cleanHint.replace(/[.]+$/, '')} beserta evaluasi bacaan santri${jenis.includes('badal') && diganti ? ` sebagai pengajar pengganti ${diganti}` : ''}.`,
    ]);
  }

  if (jenis.includes('badal')) {
    return pickVariant('abs_badal', [
      `Pengajaran pengganti (badal${diganti ? ` ${diganti}` : ''}) di ${kelas}: bimbingan tilawah, murajaah hafalan, dan penguatan adab belajar (${sesi} sesi).`,
      `Mengisi kelas badal ${kelas}${tingkat ? ` tingkat ${tingkat}` : ''} dengan materi simakan bacaan Al-Qur'an dan evaluasi tajwid dasar.`,
    ]);
  }

  return pickVariant('abs_reg', [
    `Bimbingan tilawah, setoran hafalan individu, serta penguatan tajwid dan makhraj di ${kelas} (${sesi} sesi).`,
    `Kegiatan belajar mengajar ${kelas}${tingkat ? ` (${tingkat})` : ''} meliputi pembukaan doa, simakan setoran santri, dan murajaah bersama.`,
    `Pendampingan bacaan Al-Qur'an dan hafalan harian santri ${kelas} disertai koreksi tajwid praktis (${sesi} sesi).`,
  ]);
}

function buildMapelLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const nama = str(ctx.namaMapel, 'mata pelajaran ini');
  const kategori = str(ctx.kategori, "Al-Qur'an");

  const options = [
    `Mata pelajaran ${nama} (rumpun ${kategori}) membekali santri dengan pemahaman dasar, praktik bertahap, dan pembiasaan islami sesuai tingkat belajar di TPQ.`,
    `Pembelajaran ${nama} berfokus pada penguasaan kompetensi ${kategori.toLowerCase()} secara terarah, menyenangkan, dan aplikatif dalam kehidupan sehari-hari santri.`,
    `Materi ${nama} dirancang untuk memperkuat kemampuan bacaan, pemahaman nilai-nilai ${kategori.toLowerCase()}, serta pembentukan akhlak Qur'ani santri secara berjenjang.`,
  ];
  return appendHint(pickVariant(`mapel:${kategori}`, options), hint);
}

function buildKalenderLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const judul = str(ctx.judulAgenda, 'agenda lembaga');
  const jenis = str(ctx.jenis, 'Kegiatan');
  const mulai = str(ctx.tanggalMulai);
  const selesai = str(ctx.tanggalSelesai);
  const rentang = mulai && selesai && selesai !== mulai ? `${mulai} hingga ${selesai}` : mulai;

  const options = [
    `Agenda ${jenis.toLowerCase()} "${judul}"${rentang ? ` dijadwalkan pada ${rentang}` : ''} sebagai bagian dari program akademik resmi TPQ.`,
    `Pelaksanaan ${judul} (${jenis})${rentang ? ` pada ${rentang}` : ''}; diharapkan seluruh santri dan tenaga pengajar menyesuaikan kehadiran sesuai jadwal.`,
  ];
  return appendHint(pickVariant(`kal:${jenis}`, options), hint);
}

function buildKomponenLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const nama = str(ctx.namaKomponen, 'komponen penilaian');
  const kategori = str(ctx.kategori, 'Harian');
  const bobot = str(ctx.bobotPersen);
  const mapel = str(ctx.mapel);

  const options = [
    `Penilaian ${nama} (kategori ${kategori}${bobot ? `, bobot ${bobot}%` : ''})${mapel && mapel !== 'Umum / Semua Mapel' ? ` pada mata pelajaran ${mapel}` : ''} menilai ketuntasan materi, ketelitian praktik, dan konsistensi belajar santri.`,
    `Rubrik evaluasi ${nama} berfokus pada capaian kompetensi ${kategori.toLowerCase()} secara objektif dan berkesinambungan sebagai dasar penyusunan raport santri.`,
  ];
  return appendHint(pickVariant('komp', options), hint);
}

function buildPayrollLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const ustadz = str(ctx.namaUstadz, 'Ustadz/Ustadzah');
  const periode = str(ctx.periode, 'bulan ini');
  const reg = num(ctx.sesiMengajar, 0);
  const bdl = num(ctx.sesiBadal, 0);
  const bonus = str(ctx.bonus, '0');
  const pot = str(ctx.potongan, '0');

  const detail: string[] = [];
  if (reg > 0) detail.push(`${reg} sesi mengajar reguler`);
  if (bdl > 0) detail.push(`${bdl} sesi badal`);
  if (bonus && bonus !== '0' && bonus !== 'Rp 0') detail.push(`bonus apresiasi ${bonus}`);
  if (pot && pot !== '0' && pot !== 'Rp 0') detail.push(`penyesuaian potongan ${pot}`);

  const detailText = detail.length > 0 ? ` meliputi ${detail.join(', ')}` : '';
  const options = [
    `Honor ${periode} untuk ${ustadz}${detailText}. Jazakumullahu Khairan Katsiran atas dedikasi mengajarnya.`,
    `Rekapitulasi gaji dan tunjangan periode ${periode}${detailText}. Semoga Allah membalas segala keikhlasan dan pengabdian ${ustadz}.`,
  ];
  return appendHint(pickVariant('payroll', options), hint);
}

function buildKasLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const jenis = str(ctx.jenis, 'Pemasukan');
  const kategori = str(ctx.kategori, 'Lainnya');
  const donatur = str(ctx.donatur);
  const tpq = str(ctx.namaTpq, 'TPQ');
  const cleanHint = str(hint);

  if (cleanHint) {
    return `${kategori} ${donatur ? `dari ${donatur} — ` : ''}${cleanHint.replace(/[.]+$/, '')}`;
  }

  if (jenis.toLowerCase().includes('pemasukan')) {
    return pickVariant('kas_in', [
      `Penerimaan ${kategori}${donatur ? ` dari ${donatur}` : ''} untuk operasional ${tpq}`,
      `Titipan ${kategori.toLowerCase()}${donatur ? ` a.n. ${donatur}` : ''} guna menunjang pendidikan santri`,
    ]);
  }
  return pickVariant('kas_out', [
    `Pengeluaran ${kategori.toLowerCase()} untuk kebutuhan kegiatan belajar ${tpq}`,
    `Pembayaran biaya ${kategori.toLowerCase()} operasional lembaga ${tpq}`,
  ]);
}

function buildTaglineLocal(
  ctx: Record<string, string | number | boolean | undefined | null>
): string {
  const kota = str(ctx.kota);
  const options = [
    'Mencetak Generasi Qurani yang Cerdas, Tartil, dan Berakhlak Mulia',
    'Menumbuhkan Cinta Al-Qur’an Sejak Dini dengan Kasih Sayang dan Keteladanan',
    `Lembaga Pendidikan Al-Qur’an Amanah dan Unggul${kota ? ` di ${kota}` : ''}`,
    'Bersama Membina Generasi Shaleh, Fasih Membaca, dan Cinta Sunnah',
    'Cahaya Al-Qur’an untuk Masa Depan Anak yang Berkarakter Islami',
  ];
  return pickVariant('tagline', options);
}

function buildLaporanRingkasanLocal(
  ctx: Record<string, string | number | boolean | undefined | null>,
  hint?: string
): string {
  const tpq = str(ctx.namaTpq, 'Lembaga TPQ');
  const periode = str(ctx.periodeAkademik, 'bulan ini');
  const kelas = str(ctx.filterKelas);
  const santri = num(ctx.jumlahSantriAktif, 0);
  const totalAbs = num(ctx.totalCatatanAbsensi, 0);
  const hadir = num(ctx.jumlahHadir, 0);
  const pctHadir = totalAbs > 0 ? Math.round((hadir / totalAbs) * 100) : 0;
  const setoran = num(ctx.jumlahSetoranHafalan, 0);
  const avgSet = str(ctx.rataRataNilaiSetoran, '-');
  const rentang = str(ctx.rentangKeuangan);
  const masuk = str(ctx.totalPemasukan, 'Rp 0');
  const keluar = str(ctx.totalPengeluaran, 'Rp 0');
  const selisih = str(ctx.selisihKas, 'Rp 0');

  const base = [
    `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nAlhamdulillah, dengan penuh rasa syukur kami sampaikan ringkasan perkembangan ${tpq} periode ${periode}${kelas && kelas !== 'Semua Kelas' ? ` untuk ${kelas}` : ''}. Dari ${santri} santri aktif, tercatat ${setoran} setoran hafalan/tilawah${avgSet !== '-' && avgSet !== 'Belum ada data' ? ` dengan rata-rata nilai ${avgSet}` : ''}${totalAbs > 0 ? ` serta tingkat kehadiran mencapai ${pctHadir}% (${hadir} dari ${totalAbs} catatan absensi)` : ''}.`,
    `Dari sisi transparansi keuangan${rentang ? ` (${rentang})` : ''}, total pemasukan terverifikasi tercatat sebesar ${masuk}, pengeluaran operasional sebesar ${keluar}, sehingga selisih kas pada periode tersebut adalah ${selisih}.`,
    `Kami mengucapkan Jazakumullahu Khairan Katsiran atas kepercayaan, doa, dan dukungan seluruh Wali Santri serta para donatur. Semoga Allah Subhanahu wa Ta'ala senantiasa melimpahkan keberkahan bagi generasi Qur'ani kita semua. Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
  ].join('\n\n');

  return appendHint(base, hint);
}

function buildLocalNarrative(params: GenerateNarrativeParams): string {
  const ctx = params.context || {};
  const hint = params.hint;

  switch (params.kind) {
    case 'pengumuman':
      return buildPengumumanLocal(ctx, hint);
    case 'raport_catatan':
      return buildRaportLocal(ctx, hint);
    case 'setoran_catatan':
      return buildSetoranLocal(ctx, hint);
    case 'absensi_materi':
      return buildAbsensiMateriLocal(ctx, hint);
    case 'mapel_keterangan':
      return buildMapelLocal(ctx, hint);
    case 'kalender_keterangan':
      return buildKalenderLocal(ctx, hint);
    case 'komponen_keterangan':
      return buildKomponenLocal(ctx, hint);
    case 'payroll_catatan':
      return buildPayrollLocal(ctx, hint);
    case 'kas_keterangan':
      return buildKasLocal(ctx, hint);
    case 'settings_tagline':
      return buildTaglineLocal(ctx);
    case 'laporan_ringkasan':
      return buildLaporanRingkasanLocal(ctx, hint);
    default: {
      const topic = str(params.prompt || hint, 'kegiatan pembelajaran dan pembinaan santri TPQ');
      return pickVariant('default', [
        `Assalamu'alaikum Warahmatullahi Wabarakatuh. Sehubungan dengan ${topic}, kami berkomitmen menjaga mutu pendidikan Al-Qur'an, kedisiplinan, dan akhlak mulia para santri melalui sinergi guru serta orang tua. Jazakumullahu Khairan Katsiran.`,
        `Alhamdulillah, dalam rangka mendukung ${topic}, seluruh kegiatan dilaksanakan secara tertib, edukatif, dan bernuansa Islami demi mencetak generasi Qur'ani yang cerdas serta berakhlak terpuji.`,
      ]);
    }
  }
}

function composeNarrativePrompt(params: GenerateNarrativeParams): string {
  if (params.prompt && params.prompt.trim()) {
    return params.prompt.trim();
  }
  const lines: string[] = [];
  if (params.kind) {
    lines.push(
      `Susun narasi ${params.kind.replace(/_/g, ' ')} dalam bahasa Indonesia yang santun, ringkas, islami, dan siap pakai tanpa tanda markdown.`
    );
  }
  if (params.context) {
    for (const [k, v] of Object.entries(params.context)) {
      if (v === null || v === undefined) continue;
      const clean = String(v).replace(/\s+/g, ' ').trim();
      if (clean) lines.push(`- ${k}: ${clean}`);
    }
  }
  if (params.hint?.trim()) {
    lines.push(`Arahan tambahan: ${params.hint.trim()}`);
  }
  return lines.join('\n');
}

function extractApiText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const p = payload as Record<string, unknown>;
  const candidates = [
    p.text,
    p.narrative,
    p.description,
    p.content,
    p.result,
    p.output,
    p.response,
    typeof p.data === 'string' ? p.data : undefined,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) {
      return c.trim();
    }
  }
  return '';
}

export async function generateAiNarrative(
  params: GenerateNarrativeParams
): Promise<GenerateNarrativeResult> {
  const prompt = composeNarrativePrompt(params);

  // Fast-path to smart local narrative when browser reports offline
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { text: buildLocalNarrative(params), source: 'local' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch('/api/ai-narrative', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        kind: params.kind,
        context: params.context,
        hint: params.hint?.trim() || undefined,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { text: buildLocalNarrative(params), source: 'local' };
    }

    const raw = await res.text();
    const parsed = JSON.parse(raw) as unknown;
    const text = extractApiText(parsed);
    if (!text) {
      return { text: buildLocalNarrative(params), source: 'local' };
    }

    return { text, source: 'ai' };
  } catch {
    return { text: buildLocalNarrative(params), source: 'local' };
  } finally {
    window.clearTimeout(timer);
  }
}
