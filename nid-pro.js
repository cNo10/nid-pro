(() => {
  try {
    const D = document;
    const ROOT_ID = 'nidbc-v6-root';
    const VER = '7.2';

    const existing = D.getElementById(ROOT_ID);
    if (existing && window._nb6Ver === VER && window._nb6Toggle) {
      window._nb6Toggle();
      return;
    }
    ['_nb6Cleanup', '_nb5Cleanup', '_nb4Cleanup', '_nb3Cleanup'].forEach((fn) => {
      if (typeof window[fn] === 'function') { try { window[fn](); } catch {} }
    });
    ['nfp-pro-root', 'nf-pr', 'nfp', 'nmz', 'nid-bm-pop', 'nidbc-v3-root', 'nidbc-v4-root', 'nidbc-v5-root', ROOT_ID].forEach((id) => {
      const old = D.getElementById(id);
      if (old) old.remove();
    });
    window._nb6Ver = VER;

    const TEXT_FIELDS = [
      ['nameBn',   'নাম (বাংলা)',       'বাংলা নাম'],
      ['nameEn',   'Name (English)',    'AUTO / ENGLISH NAME'],
      ['fatherBn', 'পিতার নাম (বাংলা)', 'পিতার বাংলা নাম'],
      ['fatherEn', 'Father (English)',  'AUTO / FATHER EN'],
      ['motherBn', 'মাতার নাম (বাংলা)', 'মাতার বাংলা নাম'],
      ['motherEn', 'Mother (English)',  'AUTO / MOTHER EN'],
      ['dob',      'জন্ম তারিখ',        'DD/MM/YYYY'],
      ['idNo',     'NID / জন্মনিবন্ধন', '10 / 13→17 / 17']
    ];
    const ALL_KEYS = TEXT_FIELDS.map((f) => f[0]).concat(['gender', 'religion', 'marital', 'yearly']);

    const FIELD_SHORT = {
      nameBn: 'নাম(BN)', nameEn: 'নাম(EN)', nameAny: 'নাম', yearly: 'Yearly=0',
      fatherBn: 'পিতা(BN)', fatherEn: 'পিতা(EN)', fatherAny: 'পিতা',
      motherBn: 'মাতা(BN)', motherEn: 'মাতা(EN)', motherAny: 'মাতা',
      nid: 'NID', brn: 'BRN', idBoth: 'ID', dob: 'DOB', dobD: 'দিন', dobM: 'মাস', dobY: 'বছর',
      gender: 'লিঙ্গ', religion: 'ধর্ম', marital: 'বৈবাহিক'
    };

    // --- Normalization helpers ---
    const PRE = (s) => String(s || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
      .replace(/\u09af\u09bc/g, '\u09df')
      .replace(/\u09a1\u09bc/g, '\u09dc')
      .replace(/\u09a2\u09bc/g, '\u09dd');
    const NM = (s) => PRE(s).replace(/\u09c0/g, '\u09bf');
    const NMR = (rx) => new RegExp(NM(rx.source), rx.flags);
    const EN = (s) => String(s || '').replace(/[\u09e6-\u09ef]/g, (c) => c.charCodeAt(0) - 2534);
    const ES = (s) => String(s || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
    const HAS_BN = (s) => /[\u0980-\u09ff]/.test(s);
    const HAS_LETTER = (s) => /[A-Za-z\u0980-\u09ff]/.test(s);
    const IS_EN_NAME = (s) => /^[A-Za-z][A-Za-z.\s'\-]{1,70}$/.test(s) &&
      !/\b(?:name|father|mother|spouse|male|female|bangladeshi|islam|hindu|date|birth|sex|gender|nid|pin|brn|id|no|address|office)\b/i.test(s);
    const TRIM_VAL = (s) => String(s || '')
      .replace(/^[\s:\-\u2013\u2014\u0983=|>.,;]+/, '')
      .replace(/[\s,;|\u0964]+$/, '')
      .trim();
    const CLEAN_VAL = (s) => TRIM_VAL(s).replace(/\s+/g, ' ');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // --- 13-digit NID -> 17-digit (prepend 4-digit birth year) ---
    const expandNid13 = (digits, birthYear, type) => {
      const clean = EN(digits || '').replace(/\D/g, '');
      const yr = String(EN(birthYear || '')).replace(/\D/g, '');
      if (type === 'NID' && clean.length === 13 && yr.length === 4 && +yr >= 1900 && +yr <= 2035) {
        return { value: yr + clean, expanded: true, raw13: clean };
      }
      return { value: clean, expanded: false, raw13: clean.length === 13 ? clean : '' };
    };

    // --- Offline Bengali -> English Name Transliterator ---
    const BN_DICT = {
      'মোঃ':'MD.', 'মো:':'MD.', 'মো.':'MD.', 'মো':'MD.', 'মহাঃ':'MD.', 'মোহাম্মদ':'MOHAMMAD', 'মুহাম্মদ':'MUHAMMAD', 'মহাম্মদ':'MOHAMMAD',
      'মোছাঃ':'MST.', 'মোছা:':'MST.', 'মোছা.':'MST.', 'মোছা':'MST.', 'মোছাম্মৎ':'MOSAMMAT', 'মোসাম্মৎ':'MOSAMMAT', 'মোসাম্মত':'MOSAMMAT', 'মোছাম্মত':'MOSAMMAT',
      'মুসাম্মৎ':'MOSAMMAT', 'মৃত':'LATE', 'লেট':'LATE', 'হাজি':'HAJI', 'ডাঃ':'DR.', 'ডা.':'DR.', 'শ্রি':'SRI', 'শ্রিমতি':'SRIMATI',
      'কুমার':'KUMAR', 'কুমারি':'KUMARI', 'সৈয়দ':'SYED', 'সৈয়দা':'SYEDA', 'শেখ':'SHEIKH', 'কাজি':'KAZI', 'খন্দকার':'KHONDOKAR', 'খোন্দকার':'KHONDOKAR',
      'মির':'MIR', 'শাহ':'SHAH', 'শাহ্':'SHAH', 'খান':'KHAN', 'খানম':'KHANAM', 'মোল্লা':'MOLLA', 'মোল্যা':'MOLLA', 'মন্ডল':'MONDAL',
      'মণ্ডল':'MONDAL', 'সরদার':'SARDAR', 'তালুকদার':'TALUKDAR', 'চৌধুরি':'CHOWDHURY', 'ভূঁইয়া':'BHUIYAN', 'ভুইয়া':'BHUIYAN', 'ভূইয়া':'BHUIYAN', 'মজুমদার':'MAJUMDAR',
      'পাটোয়ারি':'PATWARY', 'পাটওয়ারি':'PATWARY', 'প্রধান':'PRADHAN', 'সরকার':'SARKER', 'ব্যাপারি':'BEPARI', 'বেপারি':'BEPARI', 'ফকির':'FAKIR', 'মাতুব্বর':'MATUBBAR',
      'মাতব্বর':'MATABBAR', 'হাওলাদার':'HOWLADER', 'সিকদার':'SIKDER', 'শিকদার':'SHIKDER', 'গাজি':'GAZI', 'মুন্সি':'MUNSHI', 'মিয়া':'MIA', 'মিঞা':'MIA',
      'মিয়াহ':'MIAH', 'মৃধা':'MRIDHA', 'মাঝি':'MAJHI', 'মালি':'MALI', 'ডালি':'DALI', 'প্রামাণিক':'PRAMANIK', 'তরফদার':'TARAFDAR', 'জোয়ার্দার':'JOARDER',
      'কারিকর':'KARIKAR', 'খলিফা':'KHALIFA', 'মল্লিক':'MALLICK', 'পাল':'PAL', 'দাস':'DAS', 'রায়':'ROY', 'ঘোষ':'GHOSH', 'বসু':'BOSE',
      'বোস':'BOSE', 'সেন':'SEN', 'সাহা':'SAHA', 'কুন্ডু':'KUNDU', 'বিশ্বাস':'BISWAS', 'হালদার':'HALDER', 'বর্মন':'BARMAN', 'চক্রবর্তি':'CHAKRABORTY',
      'ভট্টাচার্য':'BHATTACHARJEE', 'মুখার্জি':'MUKHERJEE', 'ব্যানার্জি':'BANERJEE', 'চ্যাটার্জি':'CHATTERJEE', 'চন্দ্র':'CHANDRA', 'আব্দুল':'ABDUL', 'আবদুল':'ABDUL', 'আব্দুর':'ABDUR',
      'আবদুর':'ABDUR', 'আব্দুস':'ABDUS', 'আবদুস':'ABDUS', 'আব্দুল্লাহ':'ABDULLAH', 'আবদুল্লাহ':'ABDULLAH', 'আবুল':'ABUL', 'আবু':'ABU', 'আলি':'ALI',
      'আহমেদ':'AHMED', 'আহম্মদ':'AHMED', 'আহমদ':'AHMAD', 'আহম্মেদ':'AHAMMED', 'আক্তার':'AKTER', 'আখতার':'AKTER', 'আকতার':'AKTER', 'আকবর':'AKBAR',
      'আলম':'ALAM', 'আলমগির':'ALAMGIR', 'আল':'AL', 'আমিন':'AMIN', 'আমিনা':'AMINA', 'আমির':'AMIR', 'আনিছ':'ANIS', 'আনিস':'ANIS',
      'আনিসুল':'ANISUL', 'আনিসুর':'ANISUR', 'আনোয়ার':'ANOWAR', 'আনোয়ারা':'ANOWARA', 'আরা':'ARA', 'আরিফ':'ARIF', 'আরিফুল':'ARIFUL', 'আরিফুর':'ARIFUR',
      'আরিফা':'ARIFA', 'আসাদ':'ASAD', 'আসাদুল':'ASADUL', 'আসাদুজ্জামান':'ASADUZZAMAN', 'আশরাফ':'ASHRAF', 'আশরাফুল':'ASHRAFUL', 'আশরাফুর':'ASHRAFUR', 'আসমা':'ASMA',
      'আয়েশা':'AYESHA', 'আয়শা':'AYESHA', 'আজাদ':'AZAD', 'আজিজ':'AZIZ', 'আজিজুল':'AZIZUL', 'আজিজুর':'AZIZUR', 'আজম':'AZAM', 'আজহার':'AZHAR',
      'আজমল':'AZMAL', 'আফরোজা':'AFROZA', 'আকলিমা':'AKLIMA', 'আলিয়া':'ALIA', 'আনজুমান':'ANJUMAN', 'আনজুম':'ANJUM', 'আরজু':'ARJU', 'আতিয়ার':'ATIAR',
      'আউয়াল':'AWAL', 'বাবুল':'BABUL', 'বাদল':'BADAL', 'বাচ্চু':'BACHCHU', 'বাহার':'BAHAR', 'বকুল':'BAKUL', 'বাপ্পি':'BAPPI', 'বেগম':'BEGUM',
      'বেগ':'BEG', 'বেলাল':'BELAL', 'বেওয়া':'BEWA', 'বিবি':'BIBI', 'বিলাল':'BILAL', 'বোরহান':'BORHAN', 'বুলবুল':'BULBUL', 'বিলকিস':'BILKIS',
      'বদরুল':'BADRUL', 'বশির':'BASHIR', 'দেলোয়ার':'DELOWAR', 'দিদার':'DIDAR', 'দিন':'DIN', 'দুলাল':'DULAL', 'দৌলত':'DAULAT', 'দিপক':'DIPAK',
      'দিলরুবা':'DILRUBA', 'এমদাদ':'EMDAD', 'এমদাদুল':'EMDADUL', 'এনামুল':'ENAMUL', 'এরশাদ':'ERSHAD', 'এনায়েত':'ENAYET', 'এবাদুল':'EBADUL', 'এলাহি':'ELAHI',
      'এস্কেন্দার':'ESKENDER', 'ফাহিম':'FAHIM', 'ফাহিমা':'FAHIMA', 'ফয়সাল':'FAISAL', 'ফরিদ':'FARID', 'ফরিদা':'FARIDA', 'ফরিদুল':'FARIDUL', 'ফারজানা':'FARZANA',
      'ফারুক':'FARUK', 'ফাতেমা':'FATEMA', 'ফাতিমা':'FATIMA', 'ফিরোজ':'FIROZ', 'ফিরোজা':'FIROZA', 'ফজলু':'FAZLU', 'ফজলুল':'FAZLUL', 'ফজলে':'FAZLE',
      'ফয়েজ':'FAYEZ', 'গোলাম':'GOLAM', 'গফুর':'GAFUR', 'গিয়াস':'GIAS', 'গিয়াসউদ্দিন':'GIASUDDIN', 'গোলজার':'GOLZAR', 'হাবিব':'HABIB', 'হাবিবুর':'HABIBUR',
      'হাবিবুল':'HABIBUL', 'হাবিবা':'HABIBA', 'হাফিজ':'HAFIZ', 'হাফিজুর':'HAFIZUR', 'হাফিজা':'HAFIZA', 'হাজেরা':'HAJERA', 'হাকিম':'HAKIM', 'হালিমা':'HALIMA',
      'হামিদ':'HAMID', 'হামিদা':'HAMIDA', 'হানিফ':'HANIF', 'হারুন':'HARUN', 'হাসান':'HASAN', 'হাছান':'HASAN', 'হাসিনা':'HASINA', 'হাসিব':'HASIB',
      'হাসিবুল':'HASIBUL', 'হাশেম':'HASHEM', 'হায়দার':'HAYDER', 'হেলাল':'HELAL', 'হেমায়েত':'HEMAYET', 'হোসাইন':'HOSSAIN', 'হোসেন':'HOSSAIN', 'হুসাইন':'HUSSAIN',
      'হুসেন':'HOSSAIN', 'হক':'HAQUE', 'হুমায়ুন':'HUMAYUN', 'ইব্রাহিম':'IBRAHIM', 'ইদ্রিস':'IDRIS', 'ইকবাল':'IQBAL', 'ইলিয়াস':'ILIAS', 'ইমরান':'IMRAN',
      'ইমাম':'IMAM', 'ইনামুল':'INAMUL', 'ইসলাম':'ISLAM', 'ইসমাইল':'ISMAIL', 'ইসহাক':'ISHAQUE', 'ইয়াকুব':'YAKUB', 'ইয়াসিন':'YASIN', 'ইয়াসমিন':'YASMIN',
      'ইয়াছমিন':'YASMIN', 'ইয়াছিন':'YASIN', 'জাহাঙ্গির':'JAHANGIR', 'জাহান':'JAHAN', 'জাহানারা':'JAHANARA', 'জাহিদ':'JAHID', 'জাহিদুল':'JAHIDUL', 'জহির':'ZAHIR',
      'জহিরুল':'ZAHIRUL', 'জহুরা':'JOHURA', 'জালাল':'JALAL', 'জামাল':'JAMAL', 'জামিলা':'JAMILA', 'জামিল':'JAMIL', 'জান্নাত':'JANNAT', 'জান্নাতুল':'JANNATUL',
      'জসিম':'JASIM', 'জয়নাল':'JOYNAL', 'জয়':'JOY', 'জুয়েল':'JEWEL', 'জাকির':'ZAKIR', 'জামান':'ZAMAN', 'জামশেদ':'JAMSHED', 'জিয়া':'ZIA',
      'জিয়াউল':'ZIAUL', 'জিয়াউর':'ZIAUR', 'জোবাইদা':'ZOBAIDA', 'জুবায়ের':'ZUBAYER', 'জোবেদা':'JOBEDA', 'জরিফ':'ZARIF', 'জুলফিকার':'ZULFIKAR', 'জাহেদ':'ZAHED',
      'জাবেদ':'ZABED', 'জিন্নাহ':'JINNAH', 'জিল্লুর':'ZILLUR', 'জোলেখা':'JOLEKHA', 'জারিন':'ZARIN', 'কবির':'KABIR', 'কাদের':'KADER', 'কামাল':'KAMAL',
      'কামরুল':'KAMRUL', 'করিম':'KARIM', 'কাশেম':'KASHEM', 'কাওসার':'KAWSAR', 'কাউসার':'KAWSAR', 'খাদিজা':'KHADIJA', 'খালেক':'KHALEK', 'খলিল':'KHALIL',
      'খাতুন':'KHATUN', 'খোকন':'KHOKON', 'খোরশেদ':'KHURSHED', 'খায়রুল':'KHAIRUL', 'কুলসুম':'KULSUM', 'কোহিনূর':'KOHINUR', 'কামরুন্নাহার':'KAMRUNNAHAR', 'কমল':'KAMAL',
      'লাভলি':'LOVELY', 'লিটন':'LITON', 'লিপি':'LIPI', 'লতিফ':'LATIF', 'লতিফা':'LATIFA', 'লুৎফর':'LUTFOR', 'লুৎফুর':'LUTFUR', 'লুৎফা':'LUTFA',
      'লাইজু':'LAIJU', 'লাইলি':'LAILY', 'মাহবুব':'MAHBUB', 'মাহবুবুর':'MAHBUBUR', 'মাহবুবুল':'MAHBUBUL', 'মাহফুজ':'MAHFUZ', 'মাহফুজুর':'MAHFUZUR', 'মাহমুদ':'MAHMUD',
      'মাহমুদুল':'MAHMUDUL', 'মাহমুদা':'MAHMUDA', 'মাহিন':'MAHIN', 'মজিদ':'MAJID', 'মালেক':'MALEK', 'মামুন':'MAMUN', 'মানিক':'MANIK', 'মান্নান':'MANNAN',
      'মনসুর':'MANSUR', 'মনজুর':'MANJUR', 'মনজুরুল':'MANJURUL', 'মারুফ':'MARUF', 'মরিয়ম':'MARIAM', 'মাসুদ':'MASUD', 'মাসুম':'MASUM', 'মতিন':'MATIN',
      'মাজেদ':'MAJED', 'মাজেদা':'MAJEDA', 'মফিজ':'MAFIZ', 'মফিজুল':'MAFIZUL', 'মেহেদি':'MEHEDI', 'মিলন':'MILON', 'মিজান':'MIZAN', 'মিজানুর':'MIZANUR',
      'মোবারক':'MOBARAK', 'মোফাজ্জল':'MOFAZZAL', 'মোখলেস':'MOKHLES', 'মোখলেসুর':'MOKHLESUR', 'মমতা':'MOMOTA', 'মমতাজ':'MOMTAZ', 'মনির':'MONIR', 'মনিরুল':'MONIRUL',
      'মনিরুজ্জামান':'MONIRUZZAMAN', 'মনিরা':'MONIRA', 'মনোয়ার':'MONOWAR', 'মনোয়ারা':'MONOWARA', 'মোরশেদ':'MORSHED', 'মোশারফ':'MOSHARAF', 'মোশাররফ':'MOSHARRAF', 'মোস্তফা':'MOSTAFA',
      'মোস্তাফিজুর':'MOSTAFIZUR', 'মোতালেব':'MOTALEB', 'মতিউর':'MOTIUR', 'মজিবুর':'MOJIBUR', 'মুজিব':'MUJIB', 'মুজিবুর':'MUJIBUR', 'মুকুল':'MUKUL', 'মুরাদ':'MURAD',
      'মুসা':'MUSA', 'মৌসুমি':'MOUSUMI', 'মায়া':'MAYA', 'মোয়াজ্জেম':'MOAZZEM', 'মাহতাব':'MAHTAB', 'মায়মুনা':'MAIMUNA', 'মনজু':'MANJU', 'মোতাহার':'MOTAHAR',
      'মিনারুল':'MINARUL', 'নাবিলা':'NABILA', 'নাহার':'NAHAR', 'নাহিদ':'NAHID', 'নাহিদা':'NAHIDA', 'নাহিয়ান':'NAHIYAN', 'নাইম':'NAYEM', 'নাঈম':'NAYEM',
      'নাঈমা':'NAIMA', 'নজরুল':'NAZRUL', 'নাসিমা':'NASIMA', 'নাসরিন':'NASRIN', 'নাসির':'NASIR', 'নাসিরুদ্দিন':'NASIRUDDIN', 'নেছার':'NESAR', 'নাজিম':'NAZIM',
      'নাজিমুদ্দিন':'NAZIMUDDIN', 'নাজমা':'NAZMA', 'নাজমুল':'NAZMUL', 'নূর':'NUR', 'নুর':'NUR', 'নুরুল':'NURUL', 'নূরুল':'NURUL', 'নুরু':'NURU',
      'নুরজাহান':'NURJAHAN', 'নূরজাহান':'NURJAHAN', 'নুরুন্নাহার':'NURUNNAHAR', 'নুরুজ্জামান':'NURUZZAMAN', 'নাজিরা':'NAZIRA', 'নূরানি':'NURANI', 'নবিন':'NABIN', 'নেয়ামত':'NEYAMAT',
      'নিজাম':'NIZAM', 'নিলুফা':'NILUFA', 'নূরনবি':'NURNABI', 'নিঝুম':'NIJHUM', 'ওমর':'OMAR', 'ওসমান':'OSMAN', 'ওবায়দুল':'OBAIDUL', 'ওবায়দুর':'OBAIDUR',
      'অলি':'OLI', 'অলিউর':'OLIUR', 'পারভিন':'PARVIN', 'পারভেজ':'PARVEZ', 'পপি':'POPY', 'পান্না':'PANNA', 'প্রকাশ':'PROKASH', 'প্রদিপ':'PRADIP',
      'রাব্বি':'RABBI', 'রাবেয়া':'RABEYA', 'রবিউল':'ROBIUL', 'রাফি':'RAFI', 'রফিক':'RAFIQ', 'রফিকুল':'RAFIQUL', 'রাহেলা':'RAHELA', 'রহিমা':'RAHIMA',
      'রাহাত':'RAHAT', 'রহিম':'RAHIM', 'রহমান':'RAHMAN', 'রাজ্জাক':'RAZZAK', 'রাশেদ':'RASHED', 'রাশেদা':'RASHEDA', 'রাশিদ':'RASHID', 'রশিদ':'RASHID',
      'রতন':'RATAN', 'রেজা':'REZA', 'রেজাউল':'REZAUL', 'রেহানা':'REHANA', 'রিমা':'RIMA', 'রিনা':'RINA', 'রিপা':'RIPA', 'রিতা':'RITA',
      'রিয়াদ':'RIYAD', 'রিয়াজ':'RIYAZ', 'রোকসানা':'ROKSANA', 'রোকয়া':'ROKEYA', 'রোকেয়া':'ROKEYA', 'রুবেল':'RUBEL', 'রুহুল':'RUHUL', 'রুমা':'RUMA',
      'রুমি':'RUMI', 'রুনা':'RUNA', 'রফিকুন্নাহার':'RAFIQUNNAHAR', 'রাজু':'RAJU', 'রাকিব':'RAKIB', 'রাকিবুল':'RAKIBUL', 'রঞ্জিত':'RANJIT', 'রমেছা':'RAMESA',
      'রোমানা':'ROMANA', 'সাবিনা':'SABINA', 'সাবরিনা':'SABRINA', 'সাদেক':'SADEK', 'সাদিক':'SADIK', 'সাদিয়া':'SADIA', 'সাইফুল':'SAIFUL', 'সাইফুর':'SAIFUR',
      'সাইদ':'SAID', 'সাঈদ':'SAYED', 'সাঈদা':'SAIDA', 'সাজেদা':'SAJEDA', 'সাজ্জাদ':'SAJJAD', 'সালাম':'SALAM', 'সালেহ':'SALEH', 'সালেহা':'SALEHA',
      'সালমা':'SALMA', 'সামাদ':'SAMAD', 'সামসুল':'SHAMSUL', 'শামসুল':'SHAMSUL', 'শামসুর':'SHAMSUR', 'শামসুন্নাহার':'SHAMSUNNAHAR', 'সামসুন্নাহার':'SHAMSUNNAHAR', 'সানোয়ার':'SANOWAR',
      'সাত্তার':'SATTAR', 'সেলিম':'SELIM', 'সেলিনা':'SELINA', 'শাহাদাত':'SHAHADAT', 'শাহজাহান':'SHAHJAHAN', 'শাহিন':'SHAHIN', 'শাহিনা':'SHAHINA', 'শাহনাজ':'SHAHNAZ',
      'শাহানাজ':'SHAHNAZ', 'শহিদ':'SHAHID', 'শহিদুল':'SHAHIDUL', 'শাকিল':'SHAKIL', 'শাকিলা':'SHAKILA', 'শামিম':'SHAMIM', 'শামিমা':'SHAMIMA', 'শামসুদ্দিন':'SHAMSUDDIN',
      'শঙ্কর':'SHANKAR', 'শরিফ':'SHARIF', 'শরিফুল':'SHARIFUL', 'শরিফা':'SHARIFA', 'শেফালি':'SHEFALI', 'শিল্পি':'SHILPI', 'শিরিন':'SHIRIN', 'শিরিনা':'SHIRINA',
      'সিদ্দিক':'SIDDIK', 'সিদ্দিকুর':'SIDDIKUR', 'সিদ্দিকা':'SIDDIKA', 'সিরাজ':'SIRAJ', 'সিরাজুল':'SIRAJUL', 'সোহেল':'SOHEL', 'সোহরাব':'SOHRAB', 'সৌরভ':'SOURAV',
      'সুবর্ণা':'SUBORNA', 'সুফিয়া':'SUFIA', 'সুজন':'SUJON', 'সুলতান':'SULTAN', 'সুলতানা':'SULTANA', 'সুমি':'SUMI', 'সুমাইয়া':'SUMAIYA', 'সুমন':'SUMON',
      'স্বপন':'SWAPAN', 'সাইমা':'SAIMA', 'সজিব':'SOJIB', 'সঞ্জয়':'SANJOY', 'সফিউদ্দিন':'SAFIUDDIN', 'সফর':'SAFAR', 'সগির':'SAGIR', 'সহিদুল':'SAHIDUL',
      'সাহাবুদ্দিন':'SAHABUDDIN', 'সুখি':'SUKHI', 'শফিক':'SHAFIQ', 'শফিকুল':'SHAFIQUL', 'শাবানা':'SHABANA', 'তাহমিনা':'TAHMINA', 'তাহের':'TAHER', 'তাজুল':'TAZUL',
      'তানিয়া':'TANIA', 'তানভির':'TANVIR', 'তানজিম':'TANJIM', 'তন্ময়':'TANMOY', 'তারেক':'TAREK', 'তারিক':'TARIK', 'তারিকুল':'TARIKUL', 'তাসলিমা':'TASLIMA',
      'তাসনিম':'TASNIM', 'তৌহিদ':'TOWHID', 'তৌহিদুল':'TOWHIDUL', 'তুহিন':'TUHIN', 'তালেব':'TALEB', 'তমাল':'TAMAL', 'তপন':'TAPAN', 'তৈয়ব':'TOYOB',
      'উদ্দিন':'UDDIN', 'উল্লাহ':'ULLAH', 'উম্মে':'UMME', 'উজ্জ্বল':'UZZAL', 'উত্তম':'UTTAM', 'ওহাব':'WAHAB', 'ওয়াহাব':'WAHAB', 'ওয়াহিদ':'WAHID',
      'ওয়ালি':'WALI', 'ওয়াজেদ':'WAZED', 'ইউনুস':'YUNUS', 'ইউসুফ':'YUSUF'
    };
    const BN_VOWELS = { 'অ':'A','আ':'A','ই':'I','ঈ':'I','উ':'U','ঊ':'U','ঋ':'RI','এ':'E','ঐ':'OI','ও':'O','ঔ':'OU' };
    const BN_SIGNS  = { 'া':'A','ি':'I','ী':'I','ু':'U','ূ':'U','ৃ':'RI','ে':'E','ৈ':'OI','ো':'O','ৌ':'OU' };
    const BN_CONS   = {
      'ক':'K','খ':'KH','গ':'G','ঘ':'GH','ঙ':'NG','চ':'CH','ছ':'CHH','জ':'J','ঝ':'JH','ঞ':'N',
      'ট':'T','ঠ':'TH','ড':'D','ঢ':'DH','ণ':'N','ত':'T','থ':'TH','দ':'D','ধ':'DH','ন':'N',
      'প':'P','ফ':'F','ব':'B','ভ':'BH','ম':'M','য':'J','র':'R','ল':'L','শ':'SH','ষ':'SH',
      'স':'S','হ':'H','ড়':'R','ঢ়':'RH','য়':'Y','ৎ':'T','ং':'NG','ঃ':'','ঁ':'N'
    };
    const translitWord = (rawW) => {
      const w = PRE(rawW).trim();
      if (!w) return '';
      if (!HAS_BN(w)) return w.toUpperCase();
      const nw = NM(w);
      if (BN_DICT[nw]) return BN_DICT[nw];
      const pm = w.match(/^(.*?)([.,:\-\u0983;!?)]*)$/);
      const core = pm ? pm[1] : w;
      const tail = pm ? pm[2].replace(/\u0983/g, '.') : '';
      const nCore = NM(core);
      if (BN_DICT[nCore]) return BN_DICT[nCore] + tail;
      let out = '';
      const len = core.length;
      for (let i = 0; i < len; i++) {
        const ch = core[i], nx = core[i + 1] || '', nx2 = core[i + 2] || '';
        if (ch === 'ক' && nx === '্' && nx2 === 'ষ') {
          out += (i === 0 ? 'KH' : 'KSH'); i += 2;
          if (i + 1 < len && !BN_SIGNS[core[i + 1]] && core[i + 1] !== '্') out += 'A';
          continue;
        }
        if (ch === 'জ' && nx === '্' && nx2 === 'ঞ') {
          out += (i === 0 ? 'GY' : 'GG'); i += 2;
          if (i + 1 < len && !BN_SIGNS[core[i + 1]] && core[i + 1] !== '্') out += 'A';
          continue;
        }
        if (BN_VOWELS[ch]) { out += BN_VOWELS[ch]; continue; }
        if (BN_SIGNS[ch]) { out += BN_SIGNS[ch]; continue; }
        if (ch === '্') {
          if (nx === 'য') { out += (i === 1 ? 'A' : 'Y'); i++; continue; }
          if (nx === 'ব' && (i > 1 || core[0] === 'স' || core[0] === 'শ')) { out += 'W'; i++; continue; }
          if (nx === 'র') { out += 'R'; i++; continue; }
          continue;
        }
        if (BN_CONS[ch] !== undefined) {
          out += BN_CONS[ch];
          if (ch === 'ৎ' || ch === 'ং' || ch === 'ঃ' || ch === 'ঁ') continue;
          if (nx === '্' || BN_SIGNS[nx] || nx === '' || nx === 'ং' || nx === 'ঃ' || nx === 'ঁ') continue;
          if (BN_CONS[nx] !== undefined) out += 'A';
          continue;
        }
        out += EN(ch).toUpperCase();
      }
      return out.replace(/AAA+/g, 'A').replace(/([A-Z])\1\1+/g, '$1$1') + tail;
    };
    const bnToEnName = (bnStr) => {
      const s = CLEAN_VAL(bnStr);
      if (!s || !HAS_BN(s)) return '';
      return s.split(/\s+/).map(translitWord).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    };

    // --- Synonyms (Gender, Religion, Marital Status) ---
    const SYN = {
      gender: {
        Female: ['নারি', 'মহিলা', 'female', 'woman', 'girl', 'মেয়ে', 'স্ত্রি', 'f'],
        Male:   ['পুরুষ', 'male', 'man', 'boy', 'ছেলে', 'স্বামি', 'm'],
        Other:  ['তৃতিয় লিঙ্গ', 'তৃতিয়', 'হিজড়া', 'অন্যান্য', 'third gender', 'third', 'transgender', 'other', 'others']
      },
      religion: {
        Islam:     ['ইসলাম', 'মুসলিম', 'islam', 'muslim'],
        Hindu:     ['হিন্দু', 'সনাতন', 'hindu', 'hinduism', 'sanatan'],
        Christian: ['খ্রিস্টান', 'খ্রীস্টান', 'খ্রিষ্টান', 'christian', 'christianity'],
        Buddhist:  ['বৌদ্ধ', 'buddhist', 'buddhism'],
        Other:     ['অন্যান্য', 'other', 'others']
      },
      marital: {
        Married:   ['বিবাহিত', 'বিবাহিতা', 'married'],
        Unmarried: ['অবিবাহিত', 'অবিবাহিতা', 'unmarried', 'single'],
        Widowed:   ['বিধবা', 'বিপত্নিক', 'widow', 'widowed'],
        Divorced:  ['তালাকপ্রাপ্ত', 'তালাকপ্রাপ্তা', 'বিচ্ছিন্ন', 'divorced', 'separated']
      }
    };
    const normSyn = (cat, v) => {
      const s = NM(v).trim().toLowerCase();
      if (!s || !SYN[cat]) return '';
      const order = cat === 'marital'
        ? ['Unmarried', 'Divorced', 'Widowed', 'Married']
        : cat === 'gender' ? ['Female', 'Other', 'Male'] : Object.keys(SYN[cat]);
      for (const canon of order) {
        if (SYN[cat][canon].some((w) => {
          const nw = NM(w).toLowerCase();
          return nw.length === 1 ? s === nw : s.includes(nw);
        })) return canon;
      }
      return '';
    };

    const RE_FEM_NAME = NMR(/(?:^|\s)(?:মোছাঃ|মোছা\.?|মোছাম্মৎ|মোসাম্মৎ|মোসাম্মত|মোছাম্মত|মুসাম্মৎ|mst\.?|mosammat|miss|mrs\.?|ms\.?|বেগম|খাতুন|বেওয়া|আক্তার|আখতার|আকতার|বিবি|জাহান|নাহার|পারভিন|সুলতানা|ফাতেমা|ফাতিমা|সালমা|আয়েশা|আয়শা|খাদিজা|নাসিমা|নাসরিন|সাবিনা|সাবরিনা|রহিমা|রাবেয়া|হালিমা|হামিদা|রাহেলা|হাজেরা|সুমাইয়া|তাসলিমা|তানিয়া|ফারজানা|শাহানা|শাহনাজ|শাহিনা|শামিমা|শিরিন|শিরিনা|সাদিয়া|নাহিদা|আকলিমা|আফরোজা|ফরিদা|ফিরোজা|মরিয়ম|মাজেদা|রাশেদা|আনোয়ারা|মনোয়ারা|জোবাইদা|জোবেদা|রোকসানা|রোকেয়া|লাভলি|রুমা|রিমা|রিনা|রিপা|পপি|সুমি|শিলপি|নিলুফা|মৌসুমি|কুলসুম|begum|khatun|bewa|akter|akhter|akhtar|bibi|jahan|nahar|parvin|sultana|fatema|fatima|salma|ayesha|khadija|nasima|nasrin|sabina|rahima|rabeya|halima|hajera|sumaiya|taslima|tania|farzana|shahnaz|shamima|shirin|sadia|farida|mariam|rokeya|roksana|kulsum|anowara|monowara)(?=$|[\s.,])/i);
    const RE_MALE_NAME = NMR(/(?:^|\s)(?:মোঃ|মো\.|মোহাম্মদ|মুহাম্মদ|মহাম্মদ|md\.?|mohammad|muhammad|mr\.?|আব্দুল|আবদুল|আব্দুর|আবদুর|আব্দুস|আবুল|আবু|রহমান|রহিম|করিম|উদ্দিন|উল্লাহ|হোসাইন|হোসেন|হুসাইন|হাসান|আলি|আহমেদ|ইসলাম|আলম|ইব্রাহিম|ইসমাইল|ইউনুস|ইউসুফ|জামাল|কামাল|জসিম|জাহিদ|জাহাঙ্গির|নজরুল|রফিক|শফিক|সেলিম|সিরাজ|সুলতান|সোহেল|সুমন|সুজন|তারেক|তানভির|ফারুক|ফিরোজ|হাবিব|হামিদ|হারুন|হানিফ|কবির|কাদের|খালেক|খলিল|মানিক|মামুন|মাসুদ|মাসুম|মতিন|মিলন|মিজান|মনির|মোস্তফা|মুরাদ|নাসির|নুরুল|ওমর|ওসমান|রাকিব|রাজু|রাশেদ|রতন|রুবেল|সাদেক|সাইফুল|সালাম|সাত্তার|শাহাদাত|শাহজাহান|শাহিন|শহিদুল|শাকিল|শামিম|শরিফ|সিদ্দিক|মিয়া|শেখ|rahman|rahim|karim|uddin|ullah|hossain|hussain|hasan|ali|ahmed|islam|alam|ibrahim|ismail|jamal|kamal|jasim|jahid|jahangir|nazrul|rafiq|shafiq|selim|siraj|sultan|sohel|sumon|sujon|tarek|tanvir|faruk|firoz|habib|harun|kabir|kader|khalek|khalil|manik|mamun|masud|milon|mizan|monir|mostafa|murad|nasir|nurul|omar|osman|rakib|raju|rashed|rubel|saiful|salam|sattar|shahidul|shakil|shamim|sharif|siddik|mia|sheikh)(?=$|[\s.,])/i);
    const guessGender = (bn, en) => {
      const c = ((bn || '') + ' ' + (en || '')).trim();
      if (!c) return '';
      if (RE_FEM_NAME.test(c)) return 'Female';
      if (RE_MALE_NAME.test(c)) return 'Male';
      return '';
    };

    // --- Month table & Date parser ---
    const MONTHS = [
      ['01', 'jan', 'জানু'], ['02', 'feb', 'ফেব্রু'], ['03', 'mar', 'মার্চ'],
      ['04', 'apr', 'এপ্রিল'], ['05', 'may', 'মে'], ['06', 'jun', 'জুন'],
      ['07', 'jul', 'জুলাই'], ['08', 'aug', 'আগ[সষ]্ট'], ['09', 'sep', 'সেপ্টে'],
      ['10', 'oct', 'অক্টো'], ['11', 'nov', 'নভে'], ['12', 'dec', 'ডিসে']
    ];
    const mkD = (d, m, y) => ({ iso: y + '-' + m + '-' + d, dmy: d + '/' + m + '/' + y, dash: d + '-' + m + '-' + y, d, m, y, yn: +y });
    const parseDOB = (s) => {
      s = NM(EN(s));
      if (!s) return null;
      let m = s.match(/(?:^|\D)(\d{4})[\-\/.](\d{1,2})[\-\/.](\d{1,2})(?!\d)/);
      if (m && +m[1] >= 1900 && +m[1] <= 2035 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return mkD(m[3].padStart(2, '0'), m[2].padStart(2, '0'), m[1]);
      m = s.match(/(?:^|\D)(\d{1,2})[\-\/.](\d{1,2})[\-\/.](\d{4})(?!\d)/);
      if (m && +m[3] >= 1900 && +m[3] <= 2035 && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) return mkD(m[1].padStart(2, '0'), m[2].padStart(2, '0'), m[3]);
      for (const [mm, en, bn] of MONTHS) {
        const j = '(?:' + en + '|' + bn + ')';
        let x = s.match(new RegExp('(?:^|\\D)(\\d{1,2})[ \\t\\-\\/.]*' + j + '[\\w\\u0980-\\u09ff., \\t\\-\\/]*(\\d{4})(?!\\d)', 'i'));
        if (x && +x[1] >= 1 && +x[1] <= 31 && +x[2] >= 1900 && +x[2] <= 2035) return mkD(x[1].padStart(2, '0'), mm, x[2]);
        x = s.match(new RegExp(j + '[\\w\\u0980-\\u09ff.]*[ \\t\\-\\/.]+(\\d{1,2})[, \\t\\-\\/]+(\\d{4})(?!\\d)', 'i'));
        if (x && +x[1] >= 1 && +x[1] <= 31 && +x[2] >= 1900 && +x[2] <= 2035) return mkD(x[1].padStart(2, '0'), mm, x[2]);
      }
      return null;
    };

    // --- Parser Rules (already verified working on user's real NID!) ---
    const EN_TAG = '(?:\\(\\s*(?:en|eng|english|ইংরেজি(?:তে)?)\\s*\\)|in\\s+english|english|ইংরেজি(?:তে)?)';
    const BN_TAG = '(?:\\(\\s*(?:bn|bangla|bengali|বাংলা(?:য়)?)\\s*\\)|in\\s+(?:bangla|bengali)|bangla|bengali|বাংলা(?:য়)?)';
    const REL_SKIP_ANY = '(?:nationality|national\\s*id|citizenship|\\bnid\\b|\\bbrn\\b|\\bdob\\b|\\bid\\s*no\\b|date\\s*of\\s*birth|birth\\s*(?:reg\\w*|date)|passport|phone|mobile|occupation|religion|address|\\bage\\b|জাতিয়তা|নাগরিকত্ব|এন\\s*আই\\s*ডি|পরিচ(?:য়|িতি)|জন্ম\\s*(?:নিবন্ধন|তারিখ)|জন্মনিবন্ধন|জন্মতারিখ|পাসপোর্ট|মোবাইল|ফোন|পেশা|ধর্ম|ঠিকানা|বয়স)';
    const REL_OPT_NUM = '(?:\\s*(?:no\\.?|number|নং|নম্বর))?';
    const RULES_RAW = [
      ['skip', '(?:father|mother|parent|spouse|husband|wife)(?:\'s|s)?\\s+' + REL_SKIP_ANY + REL_OPT_NUM],
      ['skip', '(?:পিতা|মাতা|বাবা|মা|স্বামি|স্ত্রি)র?\\s+' + REL_SKIP_ANY + REL_OPT_NUM],
      ['skip', '(?:place\\s*of\\s*birth|birth\\s*place|জন্ম\\s*স্থান|জন্মস্থান)'],
      ['skip', '(?:date\\s*of\\s*birth\\s*in\\s*word|in\\s*words?|কথায়)'],
      ['skip', '(?:registration\\s*date|date\\s*of\\s*registration|reg\\.?\\s*date|নিবন্ধনের\\s*তারিখ|নিবন্ধন\\s*তারিখ)'],
      ['skip', '(?:date\\s*of\\s*issue|date\\s*of\\s*issuance|issue\\s*date|issuance\\s*date|nid\\s*issue|print\\s*date|প্রদানের\\s*তারিখ|ইস্যু(?:র)?\\s*তারিখ|মুদ্রণের\\s*তারিখ|মেয়াদ)'],
      ['spouse', '(?:spouse|husband|wife)(?:\'s)?(?:\\s*name)?|(?:স্বামি\\s*[/\\\\]\\s*স্ত্রি|স্বামি|স্ত্রি)(?:র\\s*নাম)?'],
      ['skip', '(?:office\\s*of\\s*the|registrar|union|upazila|district|division|ward|village|post\\s*office|pourashava|municipality|city\\s*corporation|bank|nominee|address|present\\s*address|permanent\\s*address|blood|occupation|education|voter|mobile|phone|serial|form\\s*no|certificate\\s*no|register\\s*book|book\\s*no|page\\s*no|sl\\.?\\s*no)'],
      ['skip', '(?:কার্যালয়|রেজিস্ট্রার|ইউনিয়ন|উপজেলা|থানা|জেলা|বিভাগ|ওয়ার্ড|গ্রাম|মহল্লা|মৌজা|ডাকঘর|পোস্ট|পৌরসভা|সিটি|ব্যাংক|নমিনি|ঠিকানা|বর্তমান|স্থায়ি|রক্ত|পেশা|শিক্ষা|ভোটার|মোবাইল|ফোন|ক্রমিক|ফর্ম|বই\\s*নং|পৃষ্ঠা|স্বাক্ষর|সীল)'],
      ['gender',   '(?:gender|sex|লিঙ্গ)'],
      ['religion', '(?:religion|ধর্ম)'],
      ['marital',  '(?:marital\\s*status|বৈবাহিক\\s*অবস্থা)'],
      ['fatherEn', "(?:father(?:'s)?\\s*(?:name)?\\s*" + EN_TAG + "|" + EN_TAG + "\\s*father(?:'s)?\\s*name|পিতা(?:র\\s*নাম)?\\s*" + EN_TAG + ")"],
      ['fatherBn', "(?:father(?:'s)?\\s*(?:name)?\\s*" + BN_TAG + "|পিতা(?:র\\s*নাম)?\\s*" + BN_TAG + ")"],
      ['father',   "(?:father(?:'s)?\\s*(?:name|নাম)|father(?:'s)?|পিতা(?:র\\s*নাম)?|বাবার\\s*নাম|বাবা)"],
      ['motherEn', "(?:mother(?:'s)?\\s*(?:name)?\\s*" + EN_TAG + "|" + EN_TAG + "\\s*mother(?:'s)?\\s*name|মাতা(?:র\\s*নাম)?\\s*" + EN_TAG + ")"],
      ['motherBn', "(?:mother(?:'s)?\\s*(?:name)?\\s*" + BN_TAG + "|মাতা(?:র\\s*নাম)?\\s*" + BN_TAG + ")"],
      ['mother',   "(?:mother(?:'s)?\\s*(?:name|নাম)|mother(?:'s)?|মাতা(?:র\\s*নাম)?|মায়ের\\s*নাম|মা)"],
      ['brn', "(?:birth\\s*(?:reg(?:istration)?|cert(?:ificate)?)\\s*(?:no\\.?|number|id)?|b\\.?r\\.?n\\.?|জন্ম\\s*নিবন্ধন(?:\\s*নং|\\s*নম্বর|\\s*নম্ব?)?)"],
      ['nid', "(?:smart\\s*(?:card|nid)(?:\\s*no\\.?|\\s*number)?|nid(?:\\s*no\\.?|\\s*number|\\s*card)?|national\\s*id(?:\\s*(?:no\\.?|number|card))?|ন্যাশনাল\\s*আইডি(?:\\s*নং|\\s*নম্বর)?|এন\\s*আই\\s*ডি(?:\\s*নং|\\s*নম্বর)?|আইডি(?:\\s*নং|\\s*নম্বর)|জাতিয়\\s*পরিচ(?:য়|িতি)(?:পত্র)?(?:\\s*নং|\\s*নম্বর|\\s*নম্ব?)?|পরিচয়পত্র(?:\\s*নং|\\s*নম্বর)?|পরিচিতি\\s*নম্ব?র|id\\s*(?:no\\.?|number))"],
      ['pin', "(?:pin(?:\\s*no\\.?|\\s*number)?|পিন(?:\\s*নং|\\s*নম্বর)?)"],
      ['dob', "(?:date\\s*of\\s*birth|d\\.?\\s*o\\.?\\s*b\\.?|birth\\s*date|জন্ম[\\s\\-]*তারিখ|জন্মতারিখ)"],
      ['nameEn', "(?:(?:নিবন্ধিত\\s*ব্যক্তির|আবেদনকারির|সদস্যের|সম্পূর্ণ|পূর্ণ|full|applicant|registered\\s*person(?:'s)?|person(?:'s)?|holder(?:'s)?|beneficiary)?\\s*(?:নাম|name)\\s*" + EN_TAG + "|" + EN_TAG + "\\s*(?:নাম|name))"],
      ['nameBn', "(?:(?:নিবন্ধিত\\s*ব্যক্তির|আবেদনকারির|সদস্যের|সম্পূর্ণ|পূর্ণ|full|applicant|registered\\s*person(?:'s)?|person(?:'s)?|holder(?:'s)?|beneficiary)?\\s*(?:নাম|name)\\s*" + BN_TAG + "|" + BN_TAG + "\\s*(?:নাম|name))"],
      ['name',   "(?:নিবন্ধিত\\s*ব্যক্তির\\s*নাম|আবেদনকারির\\s*নাম|সম্পূর্ণ\\s*নাম|পূর্ণ\\s*নাম|registered\\s*person(?:'s)?\\s*name|person(?:'s)?\\s*name|full\\s*name|applicant(?:'s)?\\s*name|card\\s*holder\\s*name|beneficiary\\s*name|name|নাম)"]
    ];
    const RULES = RULES_RAW.map(([k, p]) => {
      const np = NM(p);
      return [k, new RegExp('^' + np + '(?:\\s*\\([^)]*\\))?(?:[\\s:\\-\\u2013\\u2014\\u0983=|>\\t]+|$)', 'i'), new RegExp('^' + np + '(?:\\s*\\([^)]*\\))?', 'i')];
    });
    const SEP_ONLY = /^[\s:\-\u2013\u2014\u0983=|>.,]+$/;
    const isStop = (l) => !SEP_ONLY.test(l) && RULES.some((r) => r[1].test(l));

    const SPLIT_COLON_LBL = NM(
      "নিবন্ধিত\\s*ব্যক্তির\\s*নাম(?:\\s*\\([^)]*\\))?|সম্পূর্ণ\\s*নাম(?:\\s*\\([^)]*\\))?|নাম(?:\\s*\\([^)]*\\))?|" +
      "পিতা(?:র\\s*নাম)?(?:\\s*\\([^)]*\\))?|মাতা(?:র\\s*নাম)?(?:\\s*\\([^)]*\\))?|স্বামি(?:[/\\\\]স্ত্রি)?(?:র\\s*নাম)?|" +
      "পিতার\\s*(?:জাতিয়তা|এন\\s*আই\\s*ডি|nid|brn|জন্ম\\s*নিবন্ধন)|মাতার\\s*(?:জাতিয়তা|এন\\s*আই\\s*ডি|nid|brn|জন্ম\\s*নিবন্ধন)|" +
      "জন্ম[\\s\\-]*তারিখ|জন্মস্থান|জন্ম\\s*নিবন্ধন(?:\\s*নং|\\s*নম্বর)?|নিবন্ধনের\\s*তারিখ|প্রদানের\\s*তারিখ|ইস্যু(?:র)?\\s*তারিখ|" +
      "জাতিয়\\s*পরিচ(?:য়|িতি)(?:পত্র)?(?:\\s*নং|\\s*নম্বর)?|এন\\s*আই\\s*ডি(?:\\s*নং|\\s*নম্বর)?|আইডি(?:\\s*নং|\\s*নম্বর)|পিন(?:\\s*নং|\\s*নম্বর)?|" +
      "রক্তের\\s*গ্রুপ|লিঙ্গ|ধর্ম|বৈবাহিক\\s*অবস্থা|পেশা|মোবাইল(?:\\s*নং|\\s*নম্বর)?|ঠিকানা|বর্তমান\\s*ঠিকানা|স্থায়ি\\s*ঠিকানা|" +
      "Father(?:'s)?\\s*Name(?:\\s*\\([^)]*\\))?|Mother(?:'s)?\\s*Name(?:\\s*\\([^)]*\\))?|Spouse(?:'s)?\\s*Name|" +
      "Father(?:'s)?\\s*(?:Nationality|NID|BRN)|Mother(?:'s)?\\s*(?:Nationality|NID|BRN)|" +
      "Full\\s*Name(?:\\s*\\([^)]*\\))?|Name(?:\\s*\\([^)]*\\))?|Date\\s*of\\s*Birth(?:\\s*in\\s*Word)?|DOB|Birth\\s*Date|" +
      "Place\\s*of\\s*Birth|Registration\\s*Date|Date\\s*of\\s*Issu(?:e|ance)|Issue\\s*Date|" +
      "Birth\\s*Reg(?:istration)?\\s*(?:No\\.?|Number)|ID\\s*NO\\.?|NID(?:\\s*No\\.?)?|PIN(?:\\s*No\\.?)?|" +
      "Blood\\s*Group|Gender|Sex|Religion|Marital\\s*Status|Occupation|Mobile(?:\\s*No\\.?)?|Address"
    );
    const INLINE_COLON_RE = new RegExp('([ \\t,;\\u0964|])((' + SPLIT_COLON_LBL + ')\\s*[:\\u0983=])', 'gi');
    const MOD_PREV_RE = NMR(/(?:^|[\s,;\u0964|])(?:present|permanent|current|full|applicant|registered|person(?:'s)?|card|holder|beneficiary|english|bangla|bengali|father(?:'s)?|mother(?:'s)?|spouse(?:'s)?|husband(?:'s)?|wife(?:'s)?|national|smart|voter|birth|registration|date|issue|issuance|blood|marital|place|contact|of|in|পিতার|মাতার|স্বামির|স্ত্রির|বর্তমান|স্থায়ি|সম্পূর্ণ|পূর্ণ|নিবন্ধিত|ব্যক্তির|আবেদনকারির|বাংলা|ইংরেজি|জন্ম|ভোটার|এন|আই|ডি|রক্তের|বৈবাহিক)$/i);
    const INLINE_EN_BDRIS_RE = new RegExp('([\\u0980-\\u09ff\\d][ \\t,;]+)((?:Father(?:\'s)?\\s*Name|Mother(?:\'s)?\\s*Name|Father(?:\'s)?\\s*Nationality|Mother(?:\'s)?\\s*Nationality|Date\\s*of\\s*Birth|Registration\\s*Date|Date\\s*of\\s*Issu(?:e|ance)|Place\\s*of\\s*Birth|Birth\\s*Registration\\s*(?:No\\.?|Number)|Name|Sex|Gender)(?=[ \\t:]|$))', 'gi');
    const INLINE_BN_TAB_RE = NMR(/([ \t]{2,}|\t)((?:পিতার\s*নাম|মাতার\s*নাম|জন্ম[\s\-]*তারিখ|ইস্যু(?:র)?\s*তারিখ|নিবন্ধনের\s*তারিখ|লিঙ্গ|ধর্ম|নাম|জন্ম\s*নিবন্ধন|জাতিয়\s*পরিচ))/g);

    const splitLine = (ln) => {
      ln = PRE(ln);
      const nm = NM(ln);
      const cuts = new Set([0]);
      INLINE_COLON_RE.lastIndex = 0; let m;
      while ((m = INLINE_COLON_RE.exec(nm))) { const before = nm.slice(0, m.index).trim(); if (before && !MOD_PREV_RE.test(before)) cuts.add(m.index + 1); }
      INLINE_EN_BDRIS_RE.lastIndex = 0;
      while ((m = INLINE_EN_BDRIS_RE.exec(nm))) { const idx = m.index + m[1].length; const before = nm.slice(0, idx).trim(); if (before && !MOD_PREV_RE.test(before)) cuts.add(idx); }
      INLINE_BN_TAB_RE.lastIndex = 0;
      while ((m = INLINE_BN_TAB_RE.exec(nm))) cuts.add(m.index + m[1].length);
      if (cuts.size === 1) return [ln];
      const pts = [...cuts].sort((a, b) => a - b);
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const part = ln.slice(pts[i], pts[i + 1]).replace(/^[\s,;\u0964|]+|[\s,;\u0964|]+$/g, '').trim();
        if (part) out.push(part);
      }
      return out.length ? out : [ln];
    };

    const splitBilingualVal = (val) => {
      const raw = TRIM_VAL(val);
      if (!raw) return { bn: '', en: '' };
      if (HAS_BN(raw) && /[A-Za-z]{2,}/.test(raw)) {
        const m = raw.match(/^([\u0980-\u09ff\s.\u0983\-':,()]+?)(?:[ \t]{2,}|\t|\s*[\/|]\s*)([A-Za-z][A-Za-z.\s'\-]+)$/);
        if (m) return { bn: CLEAN_VAL(m[1]), en: CLEAN_VAL(m[2]) };
        const m2 = raw.match(/^([A-Za-z][A-Za-z.\s'\-]+?)(?:[ \t]{2,}|\t|\s*[\/|]\s*)([\u0980-\u09ff\s.\u0983\-':,()]+)$/);
        if (m2) return { bn: CLEAN_VAL(m2[2]), en: CLEAN_VAL(m2[1]) };
        const m3 = raw.match(/^([\u0980-\u09ff][\u0980-\u09ff\s.\u0983\-':,()]*?)\s+([A-Z][A-Za-z.\s'\-]+)$/);
        if (m3 && IS_EN_NAME(CLEAN_VAL(m3[2]))) return { bn: CLEAN_VAL(m3[1]), en: CLEAN_VAL(m3[2]) };
      }
      const flat = CLEAN_VAL(raw);
      return HAS_BN(flat) ? { bn: flat, en: '' } : { bn: '', en: flat };
    };

    const tryJSON = (raw) => {
      const t = raw.trim();
      if (!t.startsWith('{') && !t.startsWith('[')) return null;
      try {
        let obj = JSON.parse(t);
        if (Array.isArray(obj) && obj[0]) obj = obj[0];
        if (obj?.data && typeof obj.data === 'object') obj = obj.data;
        if (!obj || typeof obj !== 'object') return null;
        const flat = {};
        const fl = (o) => Object.keys(o).forEach((k) => {
          const v = o[k];
          if (v && typeof v === 'object' && !Array.isArray(v)) fl(v);
          else if (v != null && v !== '') flat[k.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, '')] = String(v).trim();
        });
        fl(obj);
        const dt = {};
        const map = {
          nameBn: ['namebn', 'namebangla', 'banglaname', 'fullnamebn', 'নাম'],
          nameEn: ['nameen', 'nameenglish', 'englishname', 'fullnameen', 'fullname', 'name'],
          fatherBn: ['fatherbn', 'fathernamebn', 'fathersnamebn', 'father', 'fathername'],
          fatherEn: ['fatheren', 'fathernameen', 'fathersnameen'],
          motherBn: ['motherbn', 'mothernamebn', 'mothersnamebn', 'mother', 'mothername'],
          motherEn: ['motheren', 'mothernameen', 'mothersnameen'],
          dob: ['dob', 'dateofbirth', 'birthdate'],
          nid: ['nid', 'nidno', 'nidnumber', 'nationalid', 'smartcard', 'id'],
          brn: ['brn', 'birthreg', 'birthregno', 'birthregistrationnumber', 'birthcertno'],
          pin: ['pin', 'pinno', 'pinnumber'],
          gender: ['gender', 'sex', 'লিঙ্গ'],
          religion: ['religion', 'ধর্ম'],
          marital: ['marital', 'maritalstatus', 'বৈবাহিকঅবস্থা'],
          spouse: ['spouse', 'spousename', 'husband', 'wife']
        };
        Object.keys(map).forEach((dk) => {
          for (const a of map[dk]) if (flat[a] && !dt[dk]) { dt[dk] = flat[a]; break; }
        });
        return Object.keys(dt).length ? dt : null;
      } catch { return null; }
    };

    const parseNIDorBC = (raw) => {
      const out = {
        nameBn: '', nameEn: '', fatherBn: '', fatherEn: '', motherBn: '', motherEn: '',
        dob: '', idNo: '', idType: 'NID', gender: '', religion: 'Islam', marital: '',
        dobObj: null, nidExpanded: false, rawId13: '', autoEn: [], genderGuessed: false
      };
      const text = PRE(raw);
      if (!text.trim()) return out;

      const lowerNm = NM(text).toLowerCase();
      const isBC = /(?:bdris|everify|birth\s*reg|birth\s*cert|জন্ম\s*নিবন্ধন|নিবন্ধন\s*বই|নিবন্ধিত\s*ব্যক্তির|date\s*of\s*birth\s*in\s*word|নিবন্ধনের\s*তারিখ|ইস্যুর\s*তারিখ)/.test(lowerNm);
      const isNID = /(?:national\s*id|nid\b|smart\s*card|জাতিয়\s*পরিচ|এন\s*আই\s*ডি|পরিচিতি\s*নম্ব|ভোটার\s*নং|\bpin\b)/.test(lowerNm.split('\n').filter((ln) => !/(?:father|mother|পিতা|মাতা)/.test(ln)).join('\n'));
      out.idType = (isBC && !isNID) ? 'BRN' : 'NID';

      let nidVal = '', brnVal = '', pinVal = '', hasSpouse = false, explicitReligion = '';
      const jsonData = tryJSON(text);
      if (jsonData) {
        if (jsonData.nameBn) { const sp = splitBilingualVal(jsonData.nameBn); if (sp.bn) out.nameBn = sp.bn; if (sp.en && !out.nameEn) out.nameEn = sp.en; }
        if (jsonData.nameEn) out.nameEn = splitBilingualVal(jsonData.nameEn).en || CLEAN_VAL(jsonData.nameEn);
        ['father', 'mother'].forEach((p) => {
          if (jsonData[p + 'Bn']) { const sp = splitBilingualVal(jsonData[p + 'Bn']); if (sp.bn) out[p + 'Bn'] = sp.bn; if (sp.en && !out[p + 'En']) out[p + 'En'] = sp.en; }
          if (jsonData[p + 'En']) out[p + 'En'] = splitBilingualVal(jsonData[p + 'En']).en || CLEAN_VAL(jsonData[p + 'En']);
        });
        if (jsonData.dob) out.dobObj = parseDOB(jsonData.dob);
        if (jsonData.nid) nidVal = EN(jsonData.nid).replace(/\D/g, '');
        if (jsonData.brn) brnVal = EN(jsonData.brn).replace(/\D/g, '');
        if (jsonData.pin) pinVal = EN(jsonData.pin).replace(/\D/g, '');
        if (jsonData.gender) out.gender = normSyn('gender', jsonData.gender);
        if (jsonData.religion) explicitReligion = normSyn('religion', jsonData.religion);
        if (jsonData.marital) out.marital = normSyn('marital', jsonData.marital);
        if (jsonData.spouse) hasSpouse = true;
      } else {
        const rawLines = [];
        text.split(/\r?\n/).forEach((ln) => { if (ln.trim()) splitLine(ln.trim()).forEach((p) => rawLines.push(p)); });
        const normLines = rawLines.map((x) => x.replace(/\u09c0/g, '\u09bf'));
        const sliceAfter = (i, rx) => TRIM_VAL(rawLines[i].slice((normLines[i].match(rx) || [''])[0].length));
        const getVal = (i, rx) => {
          const inl = sliceAfter(i, rx); if (inl) return { v: inl, nextIdx: i + 1 };
          let j = i + 1; while (j < normLines.length && SEP_ONLY.test(normLines[j])) j++;
          return j < normLines.length && !isStop(normLines[j]) ? { v: TRIM_VAL(rawLines[j]), nextIdx: j + 1 } : { v: '', nextIdx: i + 1 };
        };
        const assignName = (base, mode, v, nextIdx) => {
          if (!v || /^(?:bangladeshi|বাংলাদেশি|male|female|পুরুষ|মহিলা|নারি|islam|hindu)$/i.test(NM(v))) return;
          if (mode === 'En') { if (!out[base + 'En']) out[base + 'En'] = splitBilingualVal(v).en || CLEAN_VAL(v); }
          else {
            const sp = splitBilingualVal(v);
            if (sp.bn && !out[base + 'Bn']) out[base + 'Bn'] = sp.bn;
            if (sp.en && !out[base + 'En']) out[base + 'En'] = sp.en;
            if (mode === '' && sp.bn && !sp.en && !out[base + 'En'] && nextIdx < normLines.length && !isStop(normLines[nextIdx]) && !SEP_ONLY.test(normLines[nextIdx])) {
              const cand = CLEAN_VAL(rawLines[nextIdx]); if (IS_EN_NAME(cand)) out[base + 'En'] = cand;
            }
          }
        };
        for (let i = 0; i < normLines.length; i++) {
          const l = normLines[i];
          for (const [k, tRx, sRx] of RULES) {
            if (!tRx.test(l)) continue;
            if (k === 'skip') break;
            if (k === 'spouse') { const r = getVal(i, sRx); if (r.v && r.v.length > 1 && !/^(?:n\/?a|none|নাই|নেই|-)$/i.test(NM(r.v))) hasSpouse = true; break; }
            if (k === 'gender') { if (!out.gender) out.gender = normSyn('gender', getVal(i, sRx).v); }
            else if (k === 'religion') { if (!explicitReligion) explicitReligion = normSyn('religion', getVal(i, sRx).v); }
            else if (k === 'marital') { if (!out.marital) out.marital = normSyn('marital', getVal(i, sRx).v); }
            else if (k === 'nameEn' || k === 'nameBn' || k === 'name') { const r = getVal(i, sRx); assignName('name', k === 'nameEn' ? 'En' : k === 'nameBn' ? 'Bn' : '', r.v, r.nextIdx); }
            else if (k === 'fatherEn' || k === 'fatherBn' || k === 'father') { const r = getVal(i, sRx); assignName('father', k === 'fatherEn' ? 'En' : k === 'fatherBn' ? 'Bn' : '', r.v, r.nextIdx); }
            else if (k === 'motherEn' || k === 'motherBn' || k === 'mother') { const r = getVal(i, sRx); assignName('mother', k === 'motherEn' ? 'En' : k === 'motherBn' ? 'Bn' : '', r.v, r.nextIdx); }
            else if (k === 'dob') { if (!out.dobObj) out.dobObj = parseDOB(getVal(i, sRx).v); }
            else if (k === 'nid' || k === 'brn' || k === 'pin') {
              const dm = EN(getVal(i, sRx).v).replace(/[\s\-]/g, '').match(/\d{10,17}/);
              if (dm) { if (k === 'nid' && !nidVal) nidVal = dm[0]; else if (k === 'brn' && !brnVal) brnVal = dm[0]; else if (k === 'pin' && !pinVal) pinVal = dm[0]; }
            }
            break;
          }
        }
        if (!nidVal && !brnVal && !pinVal) {
          const safeLines = text.split(/\r?\n/).filter((ln) => !/(?:father|mother|spouse|husband|wife|পিতা|মাতা|স্বামি|স্ত্রি|parent|mobile|phone|মোবাইল|ফোন)/i.test(NM(ln)));
          const flat = EN(safeLines.join(' '));
          const m = flat.match(/(?:^|\D)(\d{17}|\d{13}|\d{10})(?!\d)/) || flat.match(/(?:^|\D)(\d{3}[\s\-]\d{3}[\s\-]\d{4})(?!\d)/) || flat.match(/(?:^|\D)(\d{3}[\s\-]\d{3}[\s\-]\d{4}[\s\-]\d{3})(?!\d)/) || flat.match(/(?:^|\D)(\d{4}[\s\-]\d{4}[\s\-]\d{4}[\s\-]\d{5})(?!\d)/);
          if (m) { const num = m[1].replace(/[\s\-]/g, ''); if (isBC && !isNID && num.length === 17) brnVal = num; else nidVal = num; }
        }
        if (!out.dobObj) {
          const safeDateLines = text.split(/\r?\n/).filter((ln) => !/(?:issue|issuance|registration|reg\.?\s*date|print|প্রদানের|ইস্যু|নিবন্ধনের|মুদ্রণ|মেয়াদ|father|mother|পিতা|মাতা)/i.test(NM(ln)));
          const cands = safeDateLines.map((ln) => parseDOB(ln)).filter((d) => d && d.yn >= 1910 && d.yn <= 2026);
          if (cands.length) { cands.sort((a, b) => a.yn - b.yn); out.dobObj = cands[0]; }
        }
      }

      if (isBC && !isNID && brnVal) { out.idNo = brnVal; out.idType = 'BRN'; }
      else if (nidVal) { out.idNo = nidVal; out.idType = 'NID'; }
      else if (brnVal) { out.idNo = brnVal; out.idType = 'BRN'; }
      else if (pinVal) { out.idNo = pinVal; out.idType = 'NID'; }

      if (out.dobObj) out.dob = out.dobObj.dmy;
      if (out.idType === 'NID' && out.idNo) {
        const exp = expandNid13(out.idNo, out.dobObj ? out.dobObj.y : '', 'NID');
        out.idNo = exp.value; out.nidExpanded = exp.expanded; out.rawId13 = exp.raw13;
      }
      [['nameBn', 'nameEn'], ['fatherBn', 'fatherEn'], ['motherBn', 'motherEn']].forEach(([bnK, enK]) => {
        if (out[bnK] && !out[enK]) { const tr = bnToEnName(out[bnK]); if (tr) { out[enK] = tr; out.autoEn.push(enK); } }
      });
      out.religion = explicitReligion || 'Islam';
      out.religionDefaulted = !explicitReligion;
      if (!out.marital && out.dobObj) {
        const t = new Date(), o = out.dobObj;
        const age = t.getFullYear() - o.yn - (t.getMonth() + 1 < +o.m || (t.getMonth() + 1 === +o.m && t.getDate() < +o.d) ? 1 : 0);
        if (age >= 0 && age < 18) out.marital = 'Unmarried';
      }
      if (!out.marital && hasSpouse) out.marital = 'Married';
      if (!out.gender) {
        if (/\bfemale\b|মহিলা|নারি/i.test(NM(text))) out.gender = 'Female';
        else if (/\bmale\b|পুরুষ/i.test(NM(text))) out.gender = 'Male';
        else if (/third\s*gender|তৃতিয়\s*লিঙ্গ|হিজড়া/i.test(NM(text))) out.gender = 'Other';
        else { const g = guessGender(out.nameBn, out.nameEn); if (g) { out.gender = g; out.genderGuessed = true; } }
      }
      return out;
    };

    // =====================================================================
    // v6.0 CONTROL DISCOVERY: Native + Custom Combobox + Visual Geometry!
    // =====================================================================
    const CTRL_SEL = 'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=file]):not([type=image]):not([type=checkbox]):not([type=radio]),textarea,select,[role="combobox"],[aria-haspopup="listbox"],button[aria-haspopup="menu"]';

    const isVisible = (el) => {
      if (!el || !el.ownerDocument) return false;
      const win = el.ownerDocument.defaultView || window;
      const st = win.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 12 && r.height > 12;
    };

    const isNativeField = (el) => el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
    const isCustomDropdown = (el) => !isNativeField(el) && (
      el.getAttribute('role') === 'combobox' ||
      el.getAttribute('aria-haspopup') === 'listbox' ||
      el.getAttribute('aria-haspopup') === 'menu'
    );

    const getText = (el) => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
    const isPopupEl = (el) => !el || root.contains(el) || Boolean(el.closest && el.closest('#' + ROOT_ID));

    const RE_STRIP_REF = NMR(/(?:\(?\s*(?:nid|national\s*id|birth\s*cert\w*|smart\s*card|এন\s*আই\s*ডি|জাতিয়\s*পরিচ(?:য়|িতি)(?:পত্র)?|পরিচয়পত্র|জন্ম\s*নিবন্ধন(?:\s*সনদ)?)\s*(?:কার্ড|সনদ)?\s*(?:অনুযায়ি|অনুসারে|মতো|মতে)\s*\)?|\(?\s*as\s*per\s*(?:nid|national\s*id|birth\s*cert\w*|smart\s*card)\s*\)?)/gi);
    const cleanHint = (s) => NM(String(s || '')).replace(RE_STRIP_REF, ' ').replace(/\s+/g, ' ').trim();

    const detectLang = (rawStr, lowerStr) => {
      if (NMR(/(?:^|[^a-z])(?:en|eng|english)(?:$|[^a-z])|ইংরেজি/).test(lowerStr) || /(?:[a-z]|^)(?:En|Eng|English)(?=$|[A-Z0-9_\-\s])/.test(rawStr)) return 'En';
      if (NMR(/(?:^|[^a-z])(?:bn|bangla|bengali)(?:$|[^a-z])|বাংলা/).test(lowerStr) || /(?:[a-z]|^)(?:Bn|Bangla|Bengali)(?=$|[A-Z0-9_\-\s])/.test(rawStr)) return 'Bn';
      return '';
    };

    const RE_BAD_NAME = NMR(/user\s*name|username|file\s*name|bank|account|branch|nominee|school|college|institute|registrar|office|union|upazila|district|division|ward|village|mouza|post|relation|খানা\s*প্রধান|সম্পর্ক|কার্যক্রম|ইউনিয়ন|উপজেলা|জেলা|বিভাগ|ব্যাংক|হিসাব|শাখা|নমিনি|বিদ্যালয়|প্রতিষ্ঠান|কার্যালয়|রেজিস্ট্রার|ওয়ার্ড|গ্রাম|মৌজা|ডাকঘর|পোস্ট/);
    const RE_REL_BAD = NMR(/(?:^|[^a-z])(?:nid|brn|dob)(?:$|[^a-z])|national\s*id|এন\s*আই\s*ডি|জাতিয়\s*পরিচ|পরিচিতি|পরিচয়|birth\s*reg|জন্ম|date\s*of\s*birth|phone|mobile|মোবাইল|ফোন|age|বয়স|nationality|জাতিয়তা/);
    const RE_IS_NID = NMR(/(?:^|[^a-z])nid(?:$|[^a-z])|national\s*id|smart\s*card|voter\s*id|identity|এন\s*আই\s*ডি|জাতিয়\s*পরিচ|জাতীয়\s*পরিচ|জাতীয়\s*পরিচ|পরিচয়পত্র|পরিচয়পত্র|পরিচিতি/);
    const RE_IS_BRN = NMR(/(?:^|[^a-z])brn(?:$|[^a-z])|birth\s*reg|birth\s*cert|জন্ম\s*নিবন্ধন|জন্মনিবন্ধন|জন্ম\s*সনদ|নিবন্ধন\s*নং|নিবন্ধন\s*নম্বর/);
    const RE_IS_FATHER = NMR(/father|পিতা|বাবা/);
    const RE_IS_MOTHER = NMR(/mother|মাতা/);
    const RE_IS_SPOUSE = NMR(/spouse|husband|wife|স্বামি|স্ত্রি/);
    const RE_IS_GENDER = NMR(/(?:^|[^a-z])(?:gender|sex)(?:$|[^a-z])|লিঙ্গ/);
    const RE_IS_YEARLY = NMR(/(?:^|[^a-z])(?:yearly(?:\s+income)?|annual(?:\s+income)?)(?:$|[^a-z])|বার্ষিক(?:\s*আয়)?|বাৎসরিক(?:\s*আয়)?/);
    const RE_IS_RELIGION = NMR(/(?:^|[^a-z])religion(?:$|[^a-z])|ধর্ম/);
    const RE_IS_MARITAL = NMR(/marital|বৈবাহিক/);
    const RE_IS_HEALTH = NMR(/(?:স্বাস্থ্য|শারীরিক)(?:গত)?\s*(?:অবস্থা|সক্ষমতা)|কর্মক্ষমতা|health\s*(?:status|condition)/);
    const RE_IS_RELATION = NMR(/relation|সম্পর্ক|খানা\s*প্রধান|ভাতা\s*কার্যক্রম/);
    const RE_IS_DOB = NMR(/(?:^|[^a-z])dob(?:$|[^a-z])|date\s*of\s*birth|dateofbirth|birth\s*date|birthdate|জন্ম[\s\-]*তারিখ|জন্মতারিখ/);
    const RE_IS_BPLACE = NMR(/birth\s*place|place\s*of\s*birth|জন্ম\s*স্থান|জন্মস্থান|registration\s*date|issue\s*date|নিবন্ধনের\s*তারিখ|প্রদানের\s*তারিখ|মৃত্যু/);
    const RE_IS_NAME = NMR(/name|নাম|পূর্ণ\s*নাম|সম্পূর্ণ\s*নাম/);

    // Avoid classifying helper/garbage text as a field label
    const isJunkLabel = (tx) => {
      if (!tx || tx.length < 2 || tx.length > 90 || !HAS_LETTER(tx)) return true;
      const nm = NM(tx).toLowerCase();
      return /^(?:ঐচ্ছিক|optional|required|প্রয়োজনীয়|পরিচিতি|তথ্য|personal|basic|verify|captcha|i'?m not a robot)$/.test(nm);
    };

    const classifyText = (rawStr, lowerStr) => {
      if (!lowerStr) return null;
      if (RE_IS_RELATION.test(lowerStr)) return null;
      const lang = detectLang(rawStr, lowerStr);

      if (RE_IS_YEARLY.test(lowerStr)) return 'yearly';
      if (RE_IS_GENDER.test(lowerStr)) return 'gender';
      if (RE_IS_RELIGION.test(lowerStr)) return 'religion';
      if (RE_IS_MARITAL.test(lowerStr)) return 'marital';
      if (RE_IS_HEALTH.test(lowerStr)) return 'health';

      if (RE_IS_FATHER.test(lowerStr)) {
        if (RE_REL_BAD.test(lowerStr)) return null;
        return lang === 'En' ? 'fatherEn' : lang === 'Bn' ? 'fatherBn' : 'fatherAny';
      }
      if (RE_IS_MOTHER.test(lowerStr)) {
        if (RE_REL_BAD.test(lowerStr)) return null;
        return lang === 'En' ? 'motherEn' : lang === 'Bn' ? 'motherBn' : 'motherAny';
      }
      if (RE_IS_SPOUSE.test(lowerStr)) return null;

      if (RE_IS_BPLACE.test(lowerStr)) return null;
      if (RE_IS_DOB.test(lowerStr) || (/\bbirth\b/.test(lowerStr) && !RE_IS_BRN.test(lowerStr))) {
        if (NMR(/(?:day|দিন)/).test(lowerStr)) return 'dobD';
        if (NMR(/(?:month|মাস)/).test(lowerStr)) return 'dobM';
        if (NMR(/(?:year|বছর|সাল)/).test(lowerStr)) return 'dobY';
        return 'dob';
      }

      const hasNid = RE_IS_NID.test(lowerStr) || /(?:[a-z]|^)Nid(?=$|[A-Z0-9_])/.test(rawStr);
      const hasBrn = RE_IS_BRN.test(lowerStr) || /(?:[a-z]|^)Brn(?=$|[A-Z0-9_])/.test(rawStr);
      if (hasNid && hasBrn) return 'idBoth';
      if (hasBrn) return 'brn';
      if (hasNid) return 'nid';

      if (RE_IS_NAME.test(lowerStr) && !RE_BAD_NAME.test(lowerStr)) {
        return lang === 'En' ? 'nameEn' : lang === 'Bn' ? 'nameBn' : 'nameAny';
      }
      return null;
    };

    // Geometry candidate cache: avoid re-querying the entire DOM for every field.
    let geometryNodeCache = new WeakMap();
    let labelInfoCache = new WeakMap();
    const resetScanCache = () => { geometryNodeCache = new WeakMap(); labelInfoCache = new WeakMap(); sibCache = new WeakMap(); };
    let sibCache = new WeakMap();
    // Measure and classify each possible label only once per scan.
    const labelInfo = (nd) => {
      let info = labelInfoCache.get(nd);
      if (info !== undefined) return info;
      info = null;
      if (!(nd.tagName === 'DIV' && nd.children.length > 3) && !nd.querySelector('input,select,textarea,[role="combobox"]')) {
        const nr = nd.getBoundingClientRect();
        if (nr.width >= 8 && nr.height >= 8 && nr.height <= 72) {
          const tx = getText(nd);
          if (!isJunkLabel(tx) && !/^(?:মৌলিক\s*তথ্য|ব্যক্তিগত\s*তথ্য|পরিচয়পত্র|যাচাইকরণ|ফ্যামিলি\s*কার্ড)$/.test(NM(tx))) {
            const cleanTx = cleanHint(tx).toLowerCase();
            info = { tx, nr, isLabelTag: /^(?:LABEL|LEGEND|TH)$/.test(nd.tagName), hasStar: tx.includes('*'),
              isSemantic: Boolean(classifyText(tx, cleanTx) || RE_IS_RELATION.test(cleanTx)) };
          }
        }
      }
      labelInfoCache.set(nd, info);
      return info;
    };
    // Visual Geometry Label Finder (works on common HTML/CSS/React/Vue/Tailwind/Radix structures)
    const findLabelByGeometry = (el, rootNode) => {
      const er = el.getBoundingClientRect();
      if (!er.width || !er.height) return '';
      const qScope = rootNode && rootNode.querySelectorAll ? rootNode : (el.ownerDocument || D);
      let nodes = geometryNodeCache.get(qScope);
      if (!nodes) {
        nodes = [...qScope.querySelectorAll('label, legend, p, span, strong, b, th, td, h1, h2, h3, h4, h5, h6, div')];
        nodes = nodes.filter((nd) => !isPopupEl(nd) && labelInfo(nd));
        geometryNodeCache.set(qScope, nodes);
      }
      const cands = [];
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        if (nd === el || nd.contains(el) || el.contains(nd)) continue;
        const info = labelInfo(nd);
        if (!info) continue;
        const { tx, nr } = info;

        // Above the input (primary layout in fc.bhata.gov.bd Screenshots 15 & 16!)
        const gapV = er.top - nr.bottom;
        const horizOverlap = Math.min(er.right, nr.right) - Math.max(er.left, nr.left);
        const leftDiff = Math.abs(nr.left - er.left);
        const isAbove = gapV >= -10 && gapV <= 64 && (horizOverlap > 10 || leftDiff <= 90);

        // Left of the input (desktop inline rows)
        const gapH = er.left - nr.right;
        const vertMidDiff = Math.abs((nr.top + nr.bottom) * 0.5 - (er.top + er.bottom) * 0.5);
        const isLeft = gapH >= -6 && gapH <= 110 && vertMidDiff <= 22;

        if (!isAbove && !isLeft) continue;
        // Skip section-level radio option labels like "জাতীয় পরিচিতি নম্বর (এনআইডি)" only? Wait: on Screenshot 15, the radio label IS above the NID box!
        // Still, prefer <label> tags and CLOSEST vertical gap (the input's own label is always closest!)
        const { isLabelTag, hasStar, isSemantic } = info;
        const dist = isAbove ? Math.max(0, gapV) + leftDiff * 0.25 : 40 + Math.max(0, gapH) + vertMidDiff;
        // Prefer semantic matches slightly when tied (so "সম্পূর্ণ নাম..." beats "মৌলিক তথ্য")
        const score = dist - (isLabelTag ? 22 : 0) - (hasStar ? 10 : 0) - (isSemantic ? 35 : 0);
        cands.push({ tx, score, dist, isLabelTag, isAbove });
      }
      if (!cands.length) return '';
      cands.sort((a, b) => a.score - b.score);
      // Avoid picking another control's sibling text far above
      const best = cands[0];
      return best.dist <= 130 ? best.tx : '';
    };

    const getHintChannels = (el, doc = el.ownerDocument || D) => {
      const rootNode = (el.getRootNode && el.getRootNode()) || doc;
      const lbls = [];
      const addLbl = (tx, force = false) => {
        tx = String(tx || '').replace(/\s+/g, ' ').trim();
        if (isJunkLabel(tx) || lbls.includes(tx)) return;
        const clean = cleanHint(tx).toLowerCase();
        // Keep meaningful field labels, not nearby explanatory paragraphs.
        if (force || classifyText(tx, clean)) lbls.push(tx);
      };
      const byId = (id) => {
        try { return (rootNode.getElementById && rootNode.getElementById(id)) || doc.getElementById(id); } catch { return null; }
      };
      // Explicit accessible associations.
      const lby = el.getAttribute('aria-labelledby');
      if (lby) lby.split(/\s+/).forEach((id) => { const nd = byId(id); if (nd) addLbl(getText(nd), true); });
      const described = el.getAttribute('aria-describedby');
      if (described) described.split(/\s+/).forEach((id) => { const nd = byId(id); if (nd) addLbl(getText(nd)); });
      if (el.id) {
        try {
          const q = 'label[for="' + CSS.escape(el.id) + '"]';
          const lb = (rootNode.querySelector && rootNode.querySelector(q)) || doc.querySelector(q);
          if (lb) addLbl(getText(lb), true);
        } catch {}
      }
      const wl = el.closest && el.closest('label');
      if (wl) addLbl(getText(wl), true);

      // Table and fieldset semantics.
      const tr = el.closest && el.closest('tr');
      if (tr) {
        const visCtrls = [...tr.querySelectorAll(CTRL_SEL)].filter((x) => isNativeField(x) && isVisible(x));
        if (visCtrls.length <= 2) { const th = tr.querySelector('th,td:first-child'); if (th && !th.contains(el)) addLbl(getText(th), true); }
      }
      const fs = el.closest && el.closest('fieldset');
      if (fs) { const lg = fs.querySelector('legend'); if (lg) addLbl(getText(lg)); }

      // Inspect nearby sibling labels in common Bootstrap, Ant, MUI and custom form layouts.
      let cur = el;
      for (let depth = 0; cur && depth < 7; depth++) {
        const parent = cur.parentElement;
        if (!parent || parent === doc.body || parent === doc.documentElement) break;
        const siblings = [...parent.children];
        for (const sib of siblings) {
          if (sib === cur) continue;
          let tx = sibCache.get(sib);
          if (tx === undefined) {
            tx = isPopupEl(sib) || sib.matches('input') || sib.querySelector(CTRL_SEL + ',input[type=radio],input[type=checkbox]') ? '' : getText(sib);
            sibCache.set(sib, tx);
          }
          if (tx.length <= 100) addLbl(tx, false);
        }
        // Common label-like descendants directly inside the field wrapper.
        try {
          parent.querySelectorAll(':scope > label, :scope > legend, :scope > .form-label, :scope > .field-label, :scope > [class*="label"], :scope > [class*="Label"], :scope > mat-label').forEach((nd) => {
            if (!nd.contains(el)) addLbl(getText(nd), true);
          });
        } catch {}
        if (lbls.length) break; // the nearest label wins
        cur = parent;
      }

      // Geometry fallback: labels above or beside fields, including mobile stacked layouts.
      const geoLabel = lbls.length ? '' : findLabelByGeometry(el, rootNode);
      if (geoLabel) addLbl(geoLabel, true);

      const rawAttrs = [el.name, el.id, el.getAttribute('aria-label'), el.getAttribute('data-label'), el.getAttribute('data-name'), el.getAttribute('data-testid')].filter(Boolean).join(' ');
      const rawPh = [el.placeholder, el.title, el.getAttribute('data-placeholder')].filter(Boolean).join(' ');
      return {
        labelRaw: lbls.join(' '),
        label: cleanHint(lbls.join(' ')).toLowerCase(),
        attrRaw: rawAttrs,
        attr: cleanHint(rawAttrs).toLowerCase(),
        ph: cleanHint(rawPh).toLowerCase(),
        geoUsed: Boolean(geoLabel)
      };
    };

    const classifyInput = (el, doc) => {
      const ch = getHintChannels(el, doc);
      let k = classifyText(ch.labelRaw, ch.label);
      if (k && /Any$/.test(k)) {
        const sub = detectLang(ch.attrRaw, ch.attr) || detectLang('', ch.ph);
        if (sub) k = k.replace(/Any$/, sub);
      }
      if (k) return { key: k, ch };

      // Check attrs
      k = classifyText(ch.attrRaw, ch.attr);
      if (k && /Any$/.test(k)) {
        const sub = detectLang('', ch.ph);
        if (sub) k = k.replace(/Any$/, sub);
      }
      if (k) return { key: k, ch };

      // Retry geometry even if DOM found a non-matching label (e.g. a stray badge/hint!)
      if (!ch.labelRaw) {
        const gRaw = findLabelByGeometry(el, (el.getRootNode && el.getRootNode()) || doc);
        const gClean = cleanHint(gRaw).toLowerCase();
        k = classifyText(gRaw, gClean);
        if (k) { ch.labelRaw = gRaw; ch.label = gClean; ch.geoUsed = true; return { key: k, ch }; }
      }

      // Check native date input
      if (el.type === 'date' && !RE_IS_BPLACE.test(ch.label + ' ' + ch.attr)) return { key: 'dob', ch };

      // Check placeholder (e.g., DD/MM/YYYY!)
      if (/^(?:dd|mm|yyyy)[\-\/](?:dd|mm|yyyy)[\-\/](?:dd|mm|yyyy)$/i.test(ch.ph)) {
        if (!RE_IS_BPLACE.test(ch.label + ' ' + ch.attr)) return { key: 'dob', ch };
      }
      k = classifyText(ch.ph, ch.ph);
      return { key: k, ch };
    };

    // --- Radio Button Auto-Selector (native + custom [role="radio"]) ---
    const getRadioOwnText = (r, doc) => {
      const parts = [];
      if (r.id) try { const lb = doc.querySelector('label[for="' + CSS.escape(r.id) + '"]'); if (lb) parts.push(getText(lb)); } catch {}
      const wl = r.closest('label'); if (wl) parts.push(getText(wl));
      if (!parts.length && r.nextElementSibling) parts.push(getText(r.nextElementSibling));
      if (!parts.length && r.parentElement) { const t = getText(r.parentElement); if (t.length < 80) parts.push(t); }
      parts.push(r.getAttribute('aria-label') || '', r.value || '');
      return NM(parts.join(' ')).toLowerCase();
    };
    const selectIdTypeRadio = (scopeEl, doc, idType) => {
      const container = (scopeEl && scopeEl.querySelectorAll) ? scopeEl : doc;
      let radios = [];
      try { radios = [...container.querySelectorAll('input[type=radio],[role="radio"]')].filter((r) => !isPopupEl(r) && !r.disabled && r.getAttribute('aria-disabled') !== 'true'); } catch {}
      if (!radios.length && container !== doc) {
        try { radios = [...doc.querySelectorAll('input[type=radio],[role="radio"]')].filter((r) => !isPopupEl(r) && !r.disabled); } catch {}
      }
      const target = radios.find((r) => {
        const tx = getRadioOwnText(r, doc);
        return idType === 'BRN'
          ? (RE_IS_BRN.test(tx) && !RE_IS_NID.test(tx)) || /(?:^|\b)(?:brn|birth|bdris)(?:\b|$)/.test(tx)
          : (RE_IS_NID.test(tx) && !RE_IS_BRN.test(tx)) || /(?:^|\b)nid(?:\b|$)/.test(tx);
      });
      if (!target) return null;
      const isChecked = target.tagName === 'INPUT' ? target.checked : target.getAttribute('aria-checked') === 'true';
      if (isChecked) return { radio: target, changed: false };
      try { target.click(); } catch {}
      if (target.tagName === 'INPUT') {
        target.checked = true;
        try { target.dispatchEvent(new Event('input', { bubbles: true })); } catch {}
        try { target.dispatchEvent(new Event('change', { bubbles: true })); } catch {}
      }
      return { radio: target, changed: true };
    };

    // --- Collect ALL visible interactive form controls (deduping custom wrappers containing native inputs) ---
    const collectVisible = (scopeDoc = D) => {
      const list = [], seen = new Set();
      resetScanCache();
      const walk = (node, doc) => {
        if (!node || !node.querySelectorAll) return;
        let els = [];
        try { els = node.querySelectorAll(CTRL_SEL); } catch {}
        for (const el of els) {
          if (seen.has(el) || isPopupEl(el) || !isVisible(el)) continue;
          // Skip custom combobox wrapper if it contains a visible native <input>/<select> inside it
          if (isCustomDropdown(el)) {
            const inner = el.querySelector('input:not([type=hidden]),select');
            if (inner && isVisible(inner)) continue;
          }
          // Skip Cloudflare/recaptcha inputs
          const nmAttr = (el.name || '') + ' ' + (el.id || '');
          if (/cf-turnstile|g-recaptcha|h-captcha/i.test(nmAttr)) continue;
          seen.add(el);
          const { key, ch } = classifyInput(el, doc);
          list.push({ el, doc, key, ch });
        }
        let all = [];
        try { all = node.querySelectorAll('*'); } catch {}
        for (const el of all) {
          if (isPopupEl(el)) continue;
          if (el.shadowRoot) walk(el.shadowRoot, doc);
          if (el.tagName === 'IFRAME') {
            try { if (el.contentDocument?.body) walk(el.contentDocument, el.contentDocument); } catch {}
          }
        }
      };
      walk(scopeDoc, scopeDoc);
      return list;
    };

    // --- Detect whether a control already has a value ---
    const isFieldFilled = (el) => {
      if (!el) return false;
      if (el.tagName === 'SELECT') {
        const opt = el.options[el.selectedIndex];
        if (!opt) return false;
        const val = String(opt.value || '').trim();
        const txt = NM(opt.text || '').trim().toLowerCase();
        return Boolean(val) && !/^--/.test(txt) && !/(?:select|choose|নির্বাচন|বাছাই)/.test(txt);
      }
      if (isCustomDropdown(el)) {
        const txt = NM(getText(el)).trim().toLowerCase();
        if (!txt || /^--/.test(txt) || /(?:select|choose|নির্বাচন|বাছাই)/.test(txt)) return false;
        return HAS_LETTER(txt);
      }
      return Boolean(String(el.value || '').trim());
    };

    // --- Clean Member Grouping (NO bogus M1..M18 spam!) ---
    const findLCA = (els) => {
      if (!els.length) return null;
      if (els.length === 1) return els[0].parentElement;
      let a = els[0];
      while (a && a !== a.ownerDocument.body) {
        if (els.every((e) => e.ownerDocument === a.ownerDocument && a.contains(e))) return a;
        a = a.parentElement;
      }
      return els[0].ownerDocument.body;
    };
    const countEmpty = (items) => items.filter((x) => x.key && !x.el.disabled && !x.el.readOnly && !isFieldFilled(x.el)).length;

    const detectMembers = () => {
      const allItems = collectVisible();
      const matched = allItems.filter((it) => it.key);

      // If zero controls matched, STILL return ONE clean "Fill Form" diagnostic button (NEVER M1..M18!)
      if (!matched.length) {
        return allItems.length ? [{ label: '⚡ Fill Form', box: D.body, doc: D, items: allItems, isSingle: true, emptyCount: 0, totalFound: allItems.length, matchedCount: 0 }] : [];
      }

      // Strategy 1: Indexed attributes (members[0], member_1) — require >= 3 matched fields per group!
      const byIdx = new Map();
      matched.forEach((it) => {
        const sig = (it.el.name || '') + ' ' + (it.el.id || '');
        const m = sig.match(/(?:member|family|person|applicant|row)s?[\s_.\-\[]*(\d+)(?:[\s_.\-\]]|$)/i);
        if (m) {
          const idx = +m[1];
          if (!byIdx.has(idx)) byIdx.set(idx, []);
          byIdx.get(idx).push(it);
        }
      });
      const validIdx = [...byIdx.entries()].filter(([, grp]) => grp.length >= 3).sort((a, b) => a[0] - b[0]);
      if (validIdx.length >= 2) {
        return validIdx.map(([, grp], pos) => ({
          label: pos === 0 ? 'Main' : 'M' + (pos + 1),
          box: findLCA(grp.map((x) => x.el)),
          doc: grp[0].doc, items: grp, isSingle: false,
          emptyCount: countEmpty(grp), totalFound: allItems.length, matchedCount: matched.length
        }));
      }

      // Strategy 2: Repeating matched key clusters (only split when a matched field genuinely repeats!)
      const clusters = [];
      let cur = { items: [], seenKeys: new Set() };
      matched.forEach((it) => {
        const ck = (it.key === 'idBoth' || it.key === 'nid' || it.key === 'brn') ? '__id__' : it.key;
        if (cur.seenKeys.has(ck) && cur.items.length >= 3) {
          clusters.push(cur);
          cur = { items: [], seenKeys: new Set() };
        }
        cur.items.push(it);
        cur.seenKeys.add(ck);
      });
      if (cur.items.length) clusters.push(cur);

      // Keep single clean "Fill Form" unless we truly have >= 2 multi-field member sections!
      if (clusters.length >= 2 && clusters.every((c) => c.items.length >= 3)) {
        return clusters.map((cl, idx) => ({
          label: idx === 0 ? 'Main' : 'M' + (idx + 1),
          box: findLCA(cl.items.map((x) => x.el)),
          doc: cl.items[0].doc, items: cl.items, isSingle: false,
          emptyCount: countEmpty(cl.items), totalFound: allItems.length, matchedCount: matched.length
        }));
      }

      // Default: ONE clean, reliable "⚡ Fill Form" covering all matched fields on screen!
      return [{
        label: '⚡ Fill Form',
        box: findLCA(matched.map((x) => x.el)),
        doc: matched[0].doc,
        items: matched,
        isSingle: true,
        emptyCount: countEmpty(matched),
        totalFound: allItems.length,
        matchedCount: matched.length
      }];
    };

    // --- Framework-Safe Value Setters (React 16-19 / Vue / Angular / Custom Combobox!) ---
    const flashEl = (el, ok = true) => {
      const prevBg = el.style.backgroundColor, prevOl = el.style.outline;
      el.style.transition = 'background-color .25s, outline .25s';
      el.style.backgroundColor = ok ? '#dcfce7' : '#fef3c7';
      el.style.outline = ok ? '2px solid #16a34a' : '2px solid #d97706';
      setTimeout(() => { el.style.backgroundColor = prevBg; el.style.outline = prevOl; }, 1100);
    };
    const fireClick = (el) => {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((ev) => {
        try {
          const Cls = ev.startsWith('pointer') && typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
          el.dispatchEvent(new Cls(ev, { bubbles: true, cancelable: true, view: el.ownerDocument.defaultView || window }));
        } catch { try { el.click(); } catch {} }
      });
    };
    const fireInputEvents = (el, val) => {
      const win = el.ownerDocument?.defaultView || window;
      const Ev = win.Event || Event;
      const IEv = win.InputEvent || (typeof InputEvent === 'function' ? InputEvent : null);
      try { el.dispatchEvent(new Ev('focus')); } catch {}
      try { el.dispatchEvent(new Ev('keydown', { bubbles: true })); } catch {}
      try {
        el.dispatchEvent(IEv
          ? new IEv('input', { bubbles: true, inputType: 'insertText', data: String(val) })
          : new Ev('input', { bubbles: true }));
      } catch { try { el.dispatchEvent(new Ev('input', { bubbles: true })); } catch {} }
      try { el.dispatchEvent(new Ev('keyup', { bubbles: true })); } catch {}
      try { el.dispatchEvent(new Ev('change', { bubbles: true })); } catch {}
      try { el.dispatchEvent(new Ev('blur')); } catch {}
      try { el.dispatchEvent(new Ev('focusout', { bubbles: true })); } catch {}
    };

    const setInputVal = (el, val) => {
      const prev = el.value;
      const win = el.ownerDocument.defaultView || window;
      const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc?.set) desc.set.call(el, val); else el.value = val;
      if (el._valueTracker) try { el._valueTracker.setValue(prev === val ? '' : prev); } catch {}
      fireInputEvents(el, val);
      flashEl(el, true);
      return true;
    };

    const matchOptionFromList = (list, key, val) => {
      const getT = (o) => NM(o.text ?? getText(o)).trim().toLowerCase();
      const getV = (o) => NM(o.value ?? o.getAttribute?.('data-value') ?? '').trim().toLowerCase();
      if (key === 'dobM') {
        const mm = val.padStart(2, '0'), mr = MONTHS.find((x) => x[0] === mm);
        return list.find((o) => {
          const ov = EN(getV(o)), ot = EN(getT(o));
          return ov === mm || ov === String(+mm) || ot === mm || ot === String(+mm) ||
            (mr && (new RegExp(mr[1], 'i').test(ot) || new RegExp(mr[2]).test(ot) || new RegExp(mr[1], 'i').test(ov)));
        });
      }
      if (key === 'dobD' || key === 'dobY') {
        const num = String(+val);
        return list.find((o) => { const ov = EN(getV(o)), ot = EN(getT(o)); return ov === val || ov === num || ot === val || ot === num; });
      }
      if (SYN[key]) {
        const canon = normSyn(key, val) || val;
        const kws = (SYN[key][canon] || [String(val).toLowerCase()]).map((w) => NM(w).toLowerCase());
        return list.find((o) => { const ot = getT(o), ov = getV(o); return kws.some((w) => ot === w || ov === w); }) ||
          list.find((o) => {
            const ot = getT(o), ov = getV(o);
            return kws.some((w) => w.length > 1 && (ot.includes(w) || ov.includes(w)) &&
              !(key === 'marital' && canon === 'Married' && /(?:অবিবাহিত|unmarried)/.test(ot)));
          });
      }
      if (key === 'health') {
        const w = NM('কর্মক্ষম');
        return list.find((o) => getT(o) === w) || list.find((o) => getT(o).startsWith(w) && !/(?:নয়|না|অক্ষম)/.test(getT(o).slice(w.length)));
      }
      const tg = NM(val).trim().toLowerCase();
      return list.find((o) => getT(o) === tg || getV(o) === tg) || list.find((o) => getT(o).includes(tg));
    };

    const setNativeSelect = (el, key, val) => {
      const opts = [...el.options].filter((o) => {
        const ov = String(o.value || '').trim();
        const ot = NM(o.text || '').trim().toLowerCase();
        return ov !== '' && !/^--/.test(ot) && !/(?:select|choose|নির্বাচন|বাছাই)/.test(ot);
      });
      if (!opts.length) return false;
      const hit = matchOptionFromList(opts, key, val);
      if (!hit) return false;
      const prev = el.value;
      const win = el.ownerDocument.defaultView || window;
      const desc = Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, 'value');
      if (desc?.set) desc.set.call(el, hit.value); else el.value = hit.value;
      hit.selected = true;
      if (el._valueTracker) try { el._valueTracker.setValue(prev); } catch {}
      fireInputEvents(el, hit.value);
      flashEl(el, true);
      return true;
    };

    // Custom Dropdown (Radix / shadcn / Ant / MUI / Headless UI / Vue-Select) Auto-Clicker!
    const setCustomDropdown = async (el, doc, key, val) => {
      fireClick(el);
      await sleep(0);
      const optSel = '[role="option"], [data-radix-collection-item], .ant-select-item-option, .p-dropdown-item, .select2-results__option, ul[role="listbox"] li, [role="listbox"] div, [role="menuitem"], .dropdown-item';
      let optNodes = [];
      for (let attempt = 0; attempt < 20; attempt++) {
        optNodes = [...doc.querySelectorAll(optSel)].filter((n) => !isPopupEl(n) && isVisible(n) && getText(n).length > 0 && getText(n).length < 60);
        if (optNodes.length) break;
        await sleep(16);
      }
      if (!optNodes.length) {
        try { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch {}
        return false;
      }
      const hit = matchOptionFromList(optNodes, key, val);
      if (hit) {
        fireClick(hit);
        await sleep(25);
        flashEl(el, true);
        return true;
      }
      try { doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch {}
      return false;
    };

    const fmtDateForEl = (el, dobObj, fb) => {
      if (!dobObj) return fb;
      if (el._flatpickr && typeof el._flatpickr.setDate === 'function') {
        try { el._flatpickr.setDate(dobObj.iso, true); flashEl(el, true); return '__FP__'; } catch {}
      }
      if (el.type === 'date') return dobObj.iso;
      const ph = (el.placeholder || '').toLowerCase();
      if (/yyyy[-\/]mm[-\/]dd/.test(ph)) return dobObj.iso.replace(/-/g, ph.includes('/') ? '/' : '-');
      if (/mm[-\/]dd[-\/]yyyy/.test(ph)) { const sep = ph.includes('/') ? '/' : '-'; return dobObj.m + sep + dobObj.d + sep + dobObj.y; }
      if (/dd-mm-yyyy/.test(ph)) return dobObj.dash;
      return dobObj.dmy;
    };

    // --- UI (Ultra-clean, compact, 2-click + tiny `?` debug button) ---
    const root = D.createElement('div');
    root.id = ROOT_ID;
    root.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
    (D.body || D.documentElement).appendChild(root);

    const style = D.createElement('style');
    style.textContent =
      `#${ROOT_ID} *{box-sizing:border-box!important;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif!important;-webkit-tap-highlight-color:transparent;letter-spacing:normal;text-transform:none}` +
      `#nb6-pill{position:fixed;bottom:18px;right:14px;background:#0f172a;color:#fff;border:2px solid #22c55e;border-radius:99px;padding:10px 15px;font-size:13px;font-weight:800;box-shadow:0 8px 24px rgba(15,23,42,.35);touch-action:none;display:none;user-select:none;cursor:pointer;line-height:1.2}` +
      `#nb6-card{position:fixed;top:8px;right:8px;width:334px;max-width:95vw;background:#fff;color:#0f172a;border:1.5px solid #cbd5e1;border-radius:14px;box-shadow:0 16px 42px rgba(15,23,42,.34);overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 16px);margin:0;padding:0;transform-origin:top right;animation:nb6-enter .16s cubic-bezier(.2,.8,.2,1) both;will-change:transform,opacity}` +
      `@keyframes nb6-enter{from{opacity:0;transform:translateY(-6px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}` +
      `#nb6-card.nb6-exit{animation:nb6-exit .12s ease-in both;pointer-events:none}` +
      `@keyframes nb6-exit{to{opacity:0;transform:translateY(-4px) scale(.99)}}` +
      `#nb6-hdr{background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;touch-action:none;user-select:none;cursor:move;margin:0}` +
      `.nb6-ttl{font-size:13px;font-weight:800;display:flex;align-items:center;gap:6px;color:#fff;margin:0}` +
      `.nb6-badge{font-size:9.5px;background:#22c55e;color:#052e16;padding:1px 6px;border-radius:99px;font-weight:800}` +
      `.nb6-hbtns{display:flex;gap:4px}` +
      `.nb6-ib{background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:7px;width:27px;height:27px;font-size:14px;font-weight:800;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0;margin:0;transition:background .12s,transform .12s}` +
      `.nb6-ib:active,.nb6-btn:active,.nb6-chip:active{transform:scale(.96)}` +
      `.nb6-logo{width:27px;height:27px;object-fit:cover;border-radius:7px;display:block}` +
      `#nb6-body{padding:8px 9px 9px;flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:6px;background:#fff}` +
      `#nb6-body>*{flex-shrink:0}` +
      `#nb6-card.mini{width:250px}` +
      `#nb6-card.mini .nb6-bar,#nb6-card.mini .nb6-fields,#nb6-card.mini .nb6-sels,#nb6-card.mini .nb6-foot,#nb6-card.mini #nb6-grip,#nb6-card.mini .nb6-msec:not(.multi),#nb6-card.mini .nb6-badge{display:none}` +
      `#nb6-card.mini #nb6-raw{height:34px}` +
      `#nb6-grip{height:18px;flex-shrink:0;cursor:ns-resize;touch-action:none;background:#f1f5f9;border-top:1px solid #e2e8f0;display:grid;place-items:center}` +
      `#nb6-grip::after{content:"";width:44px;height:4px;border-radius:4px;background:#94a3b8}` +
      `#nb6-raw{width:100%;height:46px;border:1.5px solid #cbd5e1;border-radius:8px;padding:5px 7px;font-size:11.5px;color:#0f172a;background:#f8fafc;resize:vertical;outline:0;margin:0;line-height:1.25}` +
      `#nb6-raw:focus{border-color:#16a34a;background:#fff}` +
      `.nb6-bar{display:flex;gap:5px;align-items:center}` +
      `.nb6-btn{min-height:34px;border:0;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;gap:4px;margin:0;line-height:1}` +
      `.nb6-one{background:#16a34a;color:#fff;min-height:40px;font-size:13.5px;flex-shrink:0}` +
      `.nb6-p{flex:1;background:#2563eb;color:#fff}` +
      `.nb6-c{background:#e2e8f0;color:#0f172a;padding:0 10px}` +
      `.nb6-seg{display:flex;background:#f1f5f9;border-radius:8px;padding:2px;border:1px solid #cbd5e1}` +
      `.nb6-seg button{border:0;background:transparent;padding:5px 8px;font-size:11px;font-weight:800;color:#475569;border-radius:6px;cursor:pointer;margin:0;line-height:1}` +
      `.nb6-seg button.on{background:#0f172a;color:#fff}` +
      `.nb6-fields{display:flex;flex-direction:column;gap:3px}` +
      `.nb6-row{display:flex;align-items:center;gap:4px;margin:0}` +
      `.nb6-row label{width:96px;font-size:10px;font-weight:700;color:#334155;flex-shrink:0;line-height:1.15;margin:0;display:flex;align-items:center;gap:3px;flex-wrap:wrap}` +
      `.nb6-tag{font-size:8px;background:#dbeafe;color:#1d4ed8;padding:1px 4px;border-radius:4px;font-weight:800;display:none}` +
      `.nb6-tag.exp{background:#fef3c7;color:#92400e}` +
      `.nb6-tag.show{display:inline-block}` +
      `.nb6-row input{flex:1;min-width:0;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;color:#0f172a;background:#fff;outline:0;margin:0;height:26px;line-height:1.2}` +
      `.nb6-row input:focus{border-color:#16a34a}` +
      `.nb6-pk{width:26px;height:26px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;font-size:11px;cursor:pointer;flex-shrink:0;padding:0;display:grid;place-items:center;margin:0}` +
      `.nb6-pk.on{background:#f59e0b;border-color:#d97706;color:#fff}` +
      `.nb6-sels{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-top:1px}` +
      `.nb6-selwrap{display:flex;flex-direction:column;gap:1px}` +
      `.nb6-selwrap span{font-size:9.5px;font-weight:700;color:#475569}` +
      `.nb6-selwrap select{width:100%;height:27px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;font-weight:600;color:#0f172a;background:#f8fafc;padding:0 3px;margin:0}` +
      `.nb6-msec{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:9px;padding:6px 7px;display:flex;flex-direction:column;gap:4px}` +
      `.nb6-mhdr{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:800;color:#166534}` +
      `.nb6-rf{border:0;background:#dcfce7;color:#166534;border-radius:6px;padding:2px 7px;font-size:10.5px;font-weight:800;cursor:pointer;margin:0}` +
      `.nb6-chips{display:flex;flex-wrap:wrap;gap:5px}` +
      `.nb6-chip{min-height:38px;flex:1;min-width:68px;border:0;border-radius:9px;background:#16a34a;color:#fff;font-size:13px;font-weight:800;padding:5px 10px;cursor:pointer;box-shadow:0 2px 8px rgba(22,163,74,.28);margin:0}` +
      `.nb6-chip:active{transform:scale(.96);background:#15803d}` +
      `.nb6-chip.empty{background:#64748b;box-shadow:none}` +
      `.nb6-chip small{font-weight:700;opacity:.92;font-size:10.5px;margin-left:4px}` +
      `.nb6-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;color:#475569}` +
      `.nb6-foot label{display:flex;align-items:center;gap:4px;cursor:pointer;font-weight:600;margin:0}` +
      `#nb6-st{padding:6px 8px;border-radius:7px;font-size:10.5px;font-weight:700;background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;line-height:1.35}` +
      `#nb6-st.ok{background:#f0fdf4;color:#166534;border-color:#bbf7d0}` +
      `#nb6-st.warn{background:#fffbeb;color:#92400e;border-color:#fde68a}` +
      `#nb6-dbg{display:none;width:100%;height:78px;border:1px dashed #64748b;border-radius:7px;padding:4px 6px;font:10px/1.3 monospace;background:#f8fafc;color:#0f172a;margin:0}` +
      `#nb6-dbg.show{display:block}`;
    root.appendChild(style);

    const shell = D.createElement('div');
    shell.innerHTML =
      `<div id="nb6-pill">⚡ NID/BC</div>` +
      `<div id="nb6-card">` +
      `<div id="nb6-hdr"><div class="nb6-ttl">NID / BC Filler <span class="nb6-badge">v${VER}</span></div>` +
      `<div class="nb6-hbtns"><button class="nb6-ib" id="nb6-more" title="বিস্তারিত দেখুন / লুকান">▾</button><button class="nb6-ib" id="nb6-dbg-btn" title="Copy Form Diagnostic (No personal data)"><img class="nb6-logo" alt="NID Filler logo" src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6AzSikHFKOtasgy/EPinRfClmt3reow2UbkhN+SzkdQqjk/hXmeoftQeErKdkTS9YniBwJdqJu/4CTmvMPj9qeqa38TrvTLGOe6a1hSGFIwTsG3cxA9cn9K4W28B+MZoeNFuUQAsS64J/E1lKaW7NI05S2R9P6F+0L4H1uVUa4u9PVh/rbuICNT6FlJx9TXo8M8VzCk8EqSxSKGR42DKwPQgjqK+DZ9H1Xw7OJb+1mgD/ACnP3T7Z5/8ArV7T8BPHt7p2p2/h65nNzpF2fLgwf+PaU8jK9VBOQR0yQRTUlLVClBx0aPoo9aTFONNqyB4FOXG4Z9ab1pwoGeM6Dp1tomreJfEWsGONrnUJLaN5AWbCsScDk/8A6q17bxT4f1+ZrTTtUt5ZkX549rKcfiBmtTU9Ou9QsnMMy2ryXcsztCehJGVBPTpzWL4U8EXdjdT3d9qLX8oDBTIuSM5wfy4rx67Um2e7hoyjFJnMeN5fCpB0/U9Qg81xnywhdh+QOK5nwb8OfsvifQtU0i7S606+vkjEoyjxMh3srDuNoOPpXW634TuzetJb38tuZSsgaMbWx/Eue+fXtxXT+HLa90600xzLFPNFqK7WmGCwZGQ4xjkAnBrTDTUepni6cpq9j018Ek+tMzT26mmNXqI8UUelPXg5pmfzpwoY0cddSf2VfS6e4Kqz+bExOQQ//wBcGuK1TUtW1zL2dvNp1paTv+/kXmUjjIywX19SPau7+IWnPd6fDcWcsceowkmFXOBMnBZD7dDnsT714z4t+Jb2GjyaVqXh+eObbtHnndGT6gjrXmVKNp2R69DELkTkW7G51XStSSO4Wa5trqc4lKY8tmwM7gSp6Drg8d69K0S2TVr6ztghZLCcXUjA4AZchfryTXjnhTx9Df2i6fbaRI8iKuAhxHkdye1e7fD+yitNGaRpllvp2ElyR/Bn7q/TGcevNXRpXn72hGIr+5eGx1BOab1pSaaTXoHlFHV9f0rw9B5+raja2MeMgzyBSfoOp/AV5Z4p/aR0mwY23hzTpdTmzgXFwTFCPcD7zfpXz/eXc95M01zPLPMxyzyuWY/iaqqWEmdobtycYoGe5/Cjx3e+M/ion/CSTLKNQsZ7OGFPljh+64VB2zsJz1J7123xA8Ey2cLNKEls2PyzMuQPQOOx9+lfOPhvW5PD/iLStYTKmxuop/qoYZH5Zr6L+O3jfxJp9lDbaBE1vpMoxcaim1mZifljAOcJxy3c8fXKeFVdpbPub0sS6Ou6MDwV4BuNUdltY1hs0fEtzt+UH0UfxN7dB3rm/iN4+vvBnxPuh4auBFHp1pBYSxyDek5UFmDjuQX69Qc4rtPgb488TXmkXQ19BcaPAHNtelVV0K8upAABT37HjkdPnDVdVl1fV77UpiWe8nknbP8AtMT/AFpwwyo6PVhVxDra2sj3rwr+0tpl9tg8SaZJp8ucG4tSZYvqVPzD8M16toviLR/EcPnaRqVrfJj/AJYyBmH1XqPxFfECFixyoX0AOTVq1u7iymWe3nkhkXkPG5Vh9COau5jY/9k="></button><button class="nb6-ib" id="nb6-min" title="Minimize">−</button><button class="nb6-ib" id="nb6-cls" title="Close">×</button></div></div>` +
      `<div id="nb6-body">` +
      `<textarea id="nb6-raw" placeholder="NID বা জন্মনিবন্ধনের সব তথ্য এখানে Paste করুন..."></textarea>` +
      `<button class="nb6-btn nb6-one" id="nb6-one">⚡ One Click: Paste &amp; Fill</button>` +
      `<div class="nb6-bar">` +
      `<button class="nb6-btn nb6-p" id="nb6-paste">1. Paste &amp; Read</button>` +
      `<button class="nb6-btn nb6-c" id="nb6-clr">Clear</button>` +
      `<div class="nb6-seg" title="ID Type"><button id="nb6-t-nid" class="on">NID</button><button id="nb6-t-brn">BC</button></div>` +
      `</div>` +
      `<div class="nb6-fields" id="nb6-fields"></div>` +
      `<div class="nb6-sels">` +
      `<div class="nb6-selwrap"><span>লিঙ্গ</span><select id="nb6-s-gender"><option value="">--</option><option value="Female">নারী</option><option value="Male">পুরুষ</option><option value="Other">অন্যান্য</option></select></div>` +
      `<div class="nb6-selwrap"><span>ধর্ম</span><select id="nb6-s-religion"><option value="Islam" selected>ইসলাম</option><option value="Hindu">হিন্দু</option><option value="Christian">খ্রিস্টান</option><option value="Buddhist">বৌদ্ধ</option><option value="Other">অন্যান্য</option><option value="">--</option></select></div>` +
      `<div class="nb6-selwrap"><span>বৈবাহিক</span><select id="nb6-s-marital"><option value="">--</option><option value="Married">বিবাহিত</option><option value="Unmarried">অবিবাহিত</option><option value="Widowed">বিধবা/বিপত্নীক</option><option value="Divorced">তালাকপ্রাপ্ত</option></select></div>` +
      `</div>` +
      `<div class="nb6-msec">` +
      `<div class="nb6-mhdr"><span>2. One-Click Auto Fill</span><button class="nb6-rf" id="nb6-rf">↻ Refresh</button></div>` +
      `<div class="nb6-chips" id="nb6-chips"></div>` +
      `</div>` +
      `<div class="nb6-foot"><label><input type="checkbox" id="nb6-empty" checked> শুধু ফাঁকা ঘর পূরণ</label><span id="nb6-cnt"></span></div>` +
      `<div id="nb6-st">Ready! 1. Paste &amp; Read → 2. Fill ক্লিক করুন।</div>` +
      `<textarea id="nb6-dbg" readonly placeholder="Diagnostic..."></textarea>` +
      `</div><div id="nb6-grip" title="টেনে ছোট-বড় করুন"></div></div>`;
    root.appendChild(shell);

    const $ = (id) => D.getElementById(id);
    const card = $('nb6-card'), pill = $('nb6-pill'), rawEl = $('nb6-raw'), stEl = $('nb6-st'), dbgEl = $('nb6-dbg');
    const chipsBox = $('nb6-chips'), cntEl = $('nb6-cnt');
    const selGender = $('nb6-s-gender'), selReligion = $('nb6-s-religion'), selMarital = $('nb6-s-marital');
    const inputs = {}, tags = {};
    let currentDob = null, idType = 'NID', rawId13 = '', pickKey = null, memberGroups = [], debounceTimer = null, lastRaw = '', lastNoCount = 0;

    const setStatus = (text, kind) => { stEl.textContent = text; stEl.className = kind || ''; };
    const setTag = (key, txt, exp) => {
      const tg = tags[key]; if (!tg) return;
      if (txt) { tg.textContent = txt; tg.className = 'nb6-tag show' + (exp ? ' exp' : ''); }
      else { tg.textContent = ''; tg.className = 'nb6-tag'; }
    };

    const syncNid13 = (silent) => {
      const dob = parseDOB(inputs.dob.value) || currentDob;
      if (dob) currentDob = dob;
      const curDigits = EN(inputs.idNo.value).replace(/\D/g, '');
      const base = (rawId13 && curDigits.length === 17 && curDigits.endsWith(rawId13)) ? rawId13 : curDigits;
      if (idType === 'NID' && base.length === 13 && dob && dob.y) {
        const exp = expandNid13(base, dob.y, 'NID');
        if (exp.expanded) {
          rawId13 = exp.raw13; inputs.idNo.value = exp.value; setTag('idNo', '13→17', true);
          if (!silent) setStatus('13-digit NID-এর সামনে ' + dob.y + ' যোগ করে 17-digit করা হয়েছে।', 'ok');
        }
      } else if (idType === 'BRN' && rawId13 && curDigits === (dob?.y || '') + rawId13) {
        inputs.idNo.value = rawId13; setTag('idNo', '');
      }
    };
    const setIdType = (t) => {
      idType = t === 'BRN' ? 'BRN' : 'NID';
      $('nb6-t-nid').classList.toggle('on', idType === 'NID');
      $('nb6-t-brn').classList.toggle('on', idType === 'BRN');
      syncNid13(false);
    };
    $('nb6-t-nid').onclick = () => setIdType('NID');
    $('nb6-t-brn').onclick = () => setIdType('BRN');

    const fieldsBox = $('nb6-fields');
    TEXT_FIELDS.forEach(([key, label, ph]) => {
      const row = D.createElement('div'); row.className = 'nb6-row';
      const lb = D.createElement('label');
      const sp = D.createElement('span'); sp.textContent = label;
      const tg = D.createElement('span'); tg.className = 'nb6-tag'; tags[key] = tg;
      lb.append(sp, tg);
      const inp = D.createElement('input'); inp.type = 'text'; inp.placeholder = ph; inputs[key] = inp;
      const pk = D.createElement('button'); pk.className = 'nb6-pk'; pk.textContent = '🎯'; pk.title = 'বক্সে নিজে ট্যাপ করে বসান';
      pk.onclick = () => {
        root.querySelectorAll('.nb6-pk').forEach((b) => b.classList.remove('on'));
        if (pickKey === key) { pickKey = null; setStatus('Cancelled.'); }
        else { pickKey = key; pk.classList.add('on'); setStatus('ফর্মের "' + label + '" ঘরে ট্যাপ করুন...', 'warn'); }
      };
      row.append(lb, inp, pk); fieldsBox.appendChild(row);
    });

    [['nameBn', 'nameEn'], ['fatherBn', 'fatherEn'], ['motherBn', 'motherEn']].forEach(([bnK, enK]) => {
      inputs[bnK].onblur = () => { if (inputs[bnK].value.trim() && !inputs[enK].value.trim()) { const tr = bnToEnName(inputs[bnK].value); if (tr) { inputs[enK].value = tr; setTag(enK, 'Auto'); } } };
      inputs[enK].oninput = () => setTag(enK, '');
    });
    inputs.dob.onblur = () => syncNid13(false);
    inputs.idNo.onblur = () => {
      const d = EN(inputs.idNo.value).replace(/\D/g, '');
      if (d.length === 13) rawId13 = d; else if (d.length !== 17) { rawId13 = ''; setTag('idNo', ''); }
      syncNid13(false);
    };

    const getLiveData = () => {
      const dob = parseDOB(inputs.dob.value) || currentDob;
      if (dob) currentDob = dob;
      let idNo = EN(inputs.idNo.value).replace(/\D/g, '');
      if (idType === 'NID' && idNo.length === 13 && dob?.y) {
        const exp = expandNid13(idNo, dob.y, 'NID');
        if (exp.expanded) { rawId13 = exp.raw13; idNo = exp.value; inputs.idNo.value = idNo; setTag('idNo', '13→17', true); }
      }
      const ensureEn = (bnVal, enVal, enKey) => {
        if (enVal) return enVal; if (!bnVal) return '';
        const tr = bnToEnName(bnVal); if (tr) { inputs[enKey].value = tr; setTag(enKey, 'Auto'); } return tr;
      };
      const nameBn = inputs.nameBn.value.trim(), fatherBn = inputs.fatherBn.value.trim(), motherBn = inputs.motherBn.value.trim();
      return {
        nameBn, nameEn: ensureEn(nameBn, inputs.nameEn.value.trim(), 'nameEn'),
        fatherBn, fatherEn: ensureEn(fatherBn, inputs.fatherEn.value.trim(), 'fatherEn'),
        motherBn, motherEn: ensureEn(motherBn, inputs.motherEn.value.trim(), 'motherEn'),
        dob: dob ? dob.dmy : inputs.dob.value.trim(), dobObj: dob,
        idNo, idType, gender: selGender.value, religion: selReligion.value, marital: selMarital.value
      };
    };

    const pickValForKey = (k, data) => {
      if (k === 'nameBn') return data.nameBn;
      if (k === 'nameEn') return data.nameEn;
      if (k === 'nameAny') return data.nameBn || data.nameEn;
      if (k === 'fatherBn') return data.fatherBn;
      if (k === 'fatherEn') return data.fatherEn;
      if (k === 'fatherAny') return data.fatherBn || data.fatherEn;
      if (k === 'motherBn') return data.motherBn;
      if (k === 'motherEn') return data.motherEn;
      if (k === 'motherAny') return data.motherBn || data.motherEn;
      if (k === 'nid') return data.idType === 'NID' ? data.idNo : '';
      if (k === 'brn') return data.idType === 'BRN' ? data.idNo : '';
      if (k === 'idBoth') return data.idNo;
      if (k === 'dob') return data.dob;
      if (k === 'dobD') return data.dobObj ? data.dobObj.d : '';
      if (k === 'dobM') return data.dobObj ? data.dobObj.m : '';
      if (k === 'dobY') return data.dobObj ? data.dobObj.y : '';
      if (k === 'gender') return data.gender;
      if (k === 'religion') return data.religion;
      if (k === 'marital') return data.marital;
      if (k === 'yearly') return '0';
      if (k === 'health') return 'কর্মক্ষম';
      return '';
    };

    const fillOneItem = async (el, doc, k, data, emptyOnly) => {
      if (!el || el.disabled) return 'skip';
      const val = pickValForKey(k, data);
      if (!val) return 'nodata';
      if (isCustomDropdown(el)) {
        if (emptyOnly && isFieldFilled(el)) return 'filled_already';
        return (await setCustomDropdown(el, doc, k, val)) ? 'filled' : 'nomatch';
      }
      if (el.tagName === 'SELECT') {
        if (emptyOnly && isFieldFilled(el)) return 'filled_already';
        return setNativeSelect(el, k, val) ? 'filled' : 'nomatch';
      }
      if (el.readOnly && k !== 'dob') return 'skip';
      if (emptyOnly && String(el.value || '').trim()) return 'filled_already';
      const finalVal = k === 'dob' ? fmtDateForEl(el, data.dobObj, val) : val;
      if (finalVal === '__FP__') return 'filled';
      if (el.readOnly && k === 'dob') return 'nomatch';
      setInputVal(el, finalVal);
      return 'filled';
    };

    const DEFAULT_NO_Q = [/চাকুরিজীবী|চাকরিজীবী|চাকুরীজীবী|MPO/i, /প্রতিবন্ধী/, /সামাজিক\s*নিরাপত্তা/, /সমাজসেবা\s*অধিদ|প্রশিক্ষণ\s*বা\s*আর্থিক/].map(NMR);
    const RE_OPTION_WORD = NMR(/^(?:হ্যা|হ্যাঁ|হাঁ|না|yes|no|পুরুষ|নারী|মহিলা|\*)?$/i);
    const RADIO_SEL = 'input[type=radio],[role="radio"]';
    const optionText = (r, doc) => {
      let lb = r.closest('label');
      if (!lb && r.id) lb = doc.querySelector('label[for="' + CSS.escape(r.id) + '"]');
      return NM(getText(lb) || r.getAttribute('aria-label') || getText(r.nextElementSibling) || getText(r) || getText(r.parentElement)).trim();
    };
    // The question is the closest text before the radio that is not itself an option.
    const questionBefore = (radio, scope, doc) => {
      const walker = doc.createTreeWalker(scope, 4);
      walker.currentNode = radio;
      let node;
      while ((node = walker.previousNode())) {
        if (!RE_OPTION_WORD.test(NM(node.nodeValue).trim())) return NM(getText(node.parentElement));
      }
      return '';
    };
    const isAnswered = (radio, scope) => {
      let peers = [];
      if (radio.name) peers = [...scope.querySelectorAll('input[type=radio]')].filter((x) => x.name === radio.name && x.form === radio.form);
      for (let p = radio.parentElement; peers.length < 2 && p && p !== scope; p = p.parentElement) peers = [...p.querySelectorAll(RADIO_SEL)];
      return peers.some((x) => x.checked || x.getAttribute('aria-checked') === 'true');
    };
    const selectDefaultNo = (scopeEl, doc) => {
      const scope = scopeEl === doc ? doc.body : scopeEl;
      let count = 0;
      for (const r of scope.querySelectorAll(RADIO_SEL)) {
        if (isPopupEl(r) || r.disabled || !r.parentElement.getClientRects().length) continue;
        if (!/^(?:না|no)$/i.test(optionText(r, doc))) continue;
        const q = questionBefore(r, scope, doc);
        if (!DEFAULT_NO_Q.some((rx) => rx.test(q)) || isAnswered(r, scope)) continue;
        r.click();
        flashEl(r.closest('label') || r.parentElement, false);
        count++;
      }
      return count;
    };

    const selectChoiceRadios = (scopeEl, doc, data) => {
      const scope = scopeEl === doc ? doc.body : scopeEl;
      const groups = new Map();
      for (const r of scope.querySelectorAll(RADIO_SEL)) {
        if (isPopupEl(r) || r.disabled || !r.parentElement.getClientRects().length) continue;
        const gk = r.name || r.closest('[role="radiogroup"]') || r.parentElement.parentElement;
        if (!groups.has(gk)) groups.set(gk, []);
        groups.get(gk).push(r);
      }
      let count = 0;
      for (const radios of groups.values()) {
        const q = questionBefore(radios[0], scope, doc);
        const key = classifyText(q, cleanHint(q).toLowerCase());
        if (!['gender', 'religion', 'marital', 'health'].includes(key) || isAnswered(radios[0], scope)) continue;
        const val = pickValForKey(key, data);
        if (!val) continue;
        const hit = matchOptionFromList(radios.map((r) => ({ r, text: optionText(r, doc), value: r.value })), key, val);
        if (hit) { hit.r.click(); count++; }
      }
      return count;
    };

    const fillGroup = async (group) => {
      const data = getLiveData();
      const emptyOnly = $('nb6-empty').checked;
      if (!ALL_KEYS.some((k) => Boolean(data[k]))) {
        setStatus('আগে 1. Paste & Read বাটনে চাপুন বা তথ্য paste করুন।', 'warn');
        return;
      }

      const scopeEl = group.isSingle ? group.doc : group.box;
      let filled = 0, skipped = 0, radioSwitched = false, lenWarn = false;
      const filledNames = [];
      const missedNames = [];

      // 1. Switch ID-type radio first ("জাতীয় পরিচিতি নম্বর" / "জন্মনিবন্ধন নম্বর")
      const idRadio = data.idNo ? selectIdTypeRadio(scopeEl, group.doc, data.idType) : null;
      radioSwitched = Boolean(idRadio && idRadio.changed);

      // 2. One fresh scan right before filling (give the page a moment if the radio changed)
      if (radioSwitched) await sleep(30);
      const rescanned = collectVisible(group.doc);
      const activeItems = group.isSingle ? rescanned : rescanned.filter((x) => group.box && group.box.contains(x.el));
      const safeItems = activeItems.length ? activeItems : group.items;

      // 3. Fill all non-ID fields sequentially (await handles custom dropdown portals cleanly!)
      for (const it of safeItems) {
        const k = it.key;
        if (!k || k === 'nid' || k === 'brn' || k === 'idBoth') continue;
        const res = await fillOneItem(it.el, it.doc, k, data, emptyOnly);
        if (res === 'filled') { await sleep(0); filled++; filledNames.push(FIELD_SHORT[k] || k); }
        else if (res === 'filled_already') skipped++;
        else if (res === 'nomatch') missedNames.push(FIELD_SHORT[k] || k);
      }

      // 4. ID number: by label first, otherwise the first free box after the ID-type radios
      if (data.idNo) {
        const inGroup = (x) => group.isSingle || !group.box || group.box.contains(x.el);
        const isId = (x) => x.key === 'nid' || x.key === 'brn' || x.key === 'idBoth';
        const findTargets = (items) => {
          const byLabel = items.filter((x) => isId(x) && x.el.isConnected && x.el.tagName === 'INPUT' && !x.el.readOnly && !x.el.disabled);
          if (!idRadio || !idRadio.radio.isConnected) return byLabel;
          const own = data.idType === 'BRN' ? 'brn' : 'nid';
          const exact = byLabel.filter((x) => x.key === own || x.key === 'idBoth');
          if (exact.length) return exact;
          if (byLabel.length === 1) return [{ ...byLabel[0], key: 'idBoth' }];
          const next = items.find((x) => x.el.tagName === 'INPUT' && /^(?:text|number|tel|search|)$/.test(x.el.getAttribute('type') || '') &&
            (idRadio.radio.compareDocumentPosition(x.el) & 4));
          return next && (!next.key || /Any$/.test(next.key)) ? [{ ...next, key: 'idBoth' }] : [];
        };
        let idTargets = findTargets(radioSwitched ? collectVisible(group.doc).filter(inGroup) : safeItems);
        for (let t = 0; t < 30 && !idTargets.length; t++) {
          await sleep(50);
          idTargets = findTargets(collectVisible(group.doc).filter(inGroup));
        }
        let idDone = false;
        for (const it of idTargets) {
          const val = pickValForKey(it.key, data);
          if (!val) continue;
          if (it.el.maxLength > 0 && val.length > it.el.maxLength) lenWarn = true;
          const res = await fillOneItem(it.el, it.doc, it.key, data, emptyOnly);
          if (res === 'filled') {
            filled++; filledNames.push(FIELD_SHORT[it.key] || it.key); idDone = true;
            // some forms clear the box while re-drawing after the radio change
            if (radioSwitched) { await sleep(150); if (it.el.isConnected && !it.el.value) setInputVal(it.el, val); }
          }
          else if (res === 'filled_already') { skipped++; idDone = true; }
        }
        if (!idDone) missedNames.push(data.idType === 'BRN' ? 'জন্মনিবন্ধন নম্বর' : 'NID নম্বর');
      }

      // 5. Gender / religion / marital / health shown as radio buttons
      filled += selectChoiceRadios(scopeEl, group.doc, data);

      const noCount = selectDefaultNo(scopeEl, group.doc);
      lastNoCount = noCount;
      setTimeout(refreshMembers, 60);
      if (filled > 0) {
        const extras = [];
        if (skipped) extras.push(skipped + 'টি আগে পূরণ');
        if (missedNames.length) extras.push('miss:' + missedNames.join(','));
        if (lenWarn) extras.push('maxLength!');
        setStatus('✓ ' + filled + 'টি ঘর পূরণ: ' + filledNames.join(', ') + (extras.length ? ' · ' + extras.join(' · ') : ''), 'ok');
      } else if (skipped > 0) {
        setStatus('সব মিল পাওয়া ঘর (' + skipped + 'টি) আগে থেকেই পূরণ আছে। Overwrite করতে টিক উঠিয়ে দিন।', 'warn');
      } else {
        setStatus('কোনো ঘর পূরণ হয়নি। শনাক্ত: ' + (group.matchedCount || 0) + '/' + (group.totalFound || safeItems.length) + '। Label/Dropdown না মিললে 🎯 দিয়ে নির্দিষ্ট ঘর বাছুন অথবা ? রিপোর্ট দেখুন।', 'warn');
      }
      if (noCount) setStatus(stEl.textContent + ' · ' + noCount + "টি প্রশ্নে 'না' দেওয়া হয়েছে, মিলিয়ে নিন", 'warn');
    };

    const refreshMembers = () => {
      memberGroups = detectMembers();
      chipsBox.innerHTML = '';
      if (!memberGroups.length) {
        chipsBox.innerHTML = '<span style="font-size:11px;color:#64748b">কোনো ফর্ম বক্স পাওয়া যায়নি (ফর্ম খুলে ↻ Refresh চাপুন)।</span>';
        cntEl.textContent = '';
        return;
      }
      memberGroups.forEach((g) => {
        const btn = D.createElement('button');
        btn.className = 'nb6-chip' + (g.emptyCount === 0 ? ' empty' : '');
        btn.innerHTML = ES(g.label) + '<small>(' + (g.emptyCount || 0) + '/' + (g.matchedCount || g.items.length) + ')</small>';
        btn.onclick = () => fillGroup(g);
        chipsBox.appendChild(btn);
      });
      card.querySelector('.nb6-msec').classList.toggle('multi', memberGroups.length > 1);
      const first = memberGroups[0];
      cntEl.textContent = memberGroups.length === 1
        ? first.matchedCount + '/' + first.totalFound + ' matched'
        : memberGroups.length + ' member';
    };

    const applyParsed = (raw) => {
      lastRaw = raw;
      const p = parseNIDorBC(raw);
      let cnt = 0;
      TEXT_FIELDS.forEach(([k]) => { inputs[k].value = p[k] || ''; setTag(k, ''); if (p[k]) cnt++; });
      selGender.value = p.gender || '';
      selReligion.value = p.religion || 'Islam';
      selMarital.value = p.marital || '';
      currentDob = p.dobObj; rawId13 = p.rawId13 || ''; setIdType(p.idType);
      p.autoEn.forEach((k) => setTag(k, 'Auto'));
      if (p.nidExpanded) setTag('idNo', '13→17', true);
      refreshMembers();

      if (cnt) {
        const notes = [p.idType];
        if (p.nidExpanded) notes.push('13→17d');
        if (p.autoEn.length) notes.push('AutoEN:' + p.autoEn.length);
        if (p.gender) notes.push(p.gender === 'Female' ? 'নারী' : p.gender === 'Male' ? 'পুরুষ' : 'অন্যান্য');
        notes.push(p.religion === 'Islam' ? 'ইসলাম' : p.religion);
        setStatus(cnt + '/8 ready (' + notes.join(' · ') + ') → নিচে Fill ক্লিক করুন।', cnt >= 4 ? 'ok' : 'warn');
      } else {
        setStatus('তথ্য শনাক্ত হয়নি। NID বা জন্মনিবন্ধনের লেখা copy করুন।', 'warn');
      }
      p.count = cnt;
      return p;
    };

    // Zero-PII Diagnostic Exporter (`?` button) — NEVER includes user's actual field values or NID!
    $('nb6-dbg-btn').onclick = async () => {
      const shown = dbgEl.classList.toggle('show');
      if (!shown) return;
      const items = collectVisible();
      const report = items.map((it, idx) => ({
        i: idx + 1,
        tag: it.el.tagName.toLowerCase(),
        type: it.el.type || '',
        role: it.el.getAttribute('role') || '',
        ro: Boolean(it.el.readOnly),
        dis: Boolean(it.el.disabled),
        hasVal: isFieldFilled(it.el),
        ph: (it.el.placeholder || '').slice(0, 28),
        name: (it.el.name || '').slice(0, 28),
        id: (it.el.id || '').slice(0, 28),
        lbl: (it.ch.labelRaw || '').slice(0, 42),
        geo: it.ch.geoUsed,
        key: it.key || ''
      }));
      const txt = JSON.stringify({ v: VER, url: location.pathname, n: report.length, f: report });
      dbgEl.value = txt;
      try { await navigator.clipboard.writeText(txt); setStatus('Diagnostic কপি হয়েছে (কোনো NID/নাম নেই)। Chat-e paste করুন।', 'ok'); }
      catch { dbgEl.select(); try { D.execCommand('copy'); } catch {} setStatus('নিচের বক্সের লেখা কপি করে Chat-e দিন।', 'warn'); }
    };

    rawEl.oninput = () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => { if (rawEl.value.trim() && rawEl.value !== lastRaw) applyParsed(rawEl.value); }, 110); };
    rawEl.onpaste = () => { clearTimeout(debounceTimer); setTimeout(() => applyParsed(rawEl.value), 30); };
    $('nb6-paste').onclick = async () => {
      try {
        const txt = await navigator.clipboard.readText();
        if (!txt) { setStatus('Clipboard খালি! আগে তথ্য কপি করুন।', 'warn'); return; }
        rawEl.value = txt; applyParsed(txt);
      } catch {
        rawEl.focus(); setStatus('উপরের বক্সে চেপে ধরে Paste করুন।', 'warn');
      }
    };
    $('nb6-one').onclick = async () => {
      let txt = '';
      try { txt = await navigator.clipboard.readText(); }
      catch { rawEl.focus(); setStatus('Clipboard পড়া যায়নি। উপরের বক্সে Paste করে Fill চাপুন।', 'warn'); return; }
      if (!txt.trim()) { setStatus('Clipboard খালি! আগে তথ্য কপি করুন।', 'warn'); return; }
      rawEl.value = txt;
      const p = applyParsed(txt);
      if (!p.count) return;
      if (memberGroups.length !== 1) { setStatus(memberGroups.length ? 'একাধিক সদস্য আছে, নিচ থেকে একটি বেছে নিন।' : 'ফর্ম পাওয়া যায়নি। ফর্ম খুলে ↻ Refresh চাপুন।', 'warn'); return; }
      await fillGroup(memberGroups[0]);
      const check = [];
      if (p.genderGuessed) check.push('লিঙ্গ (নাম থেকে অনুমান)');
      if (p.religionDefaulted) check.push('ধর্ম (ধরে নেওয়া: ইসলাম)');
      if (lastNoCount) check.push(lastNoCount + "টি 'না' উত্তর");
      if (check.length) setStatus(stEl.textContent + ' · যাচাই করুন: ' + check.join(', '), 'warn');
    };
    $('nb6-clr').onclick = () => {
      lastRaw = ''; rawEl.value = ''; currentDob = null; rawId13 = '';
      TEXT_FIELDS.forEach(([k]) => { inputs[k].value = ''; setTag(k, ''); });
      selGender.value = ''; selReligion.value = 'Islam'; selMarital.value = '';
      dbgEl.classList.remove('show');
      setStatus('Clear হয়েছে। পরের সদস্যের তথ্য Paste করুন।');
      refreshMembers();
    };
    $('nb6-rf').onclick = () => { refreshMembers(); setStatus('Refresh সম্পন্ন।'); };

    const attachedDocs = new Set();
    const onDocClick = async (e) => {
      if (!pickKey || isPopupEl(e.target)) return;
      const doc = e.target.ownerDocument || D;
      let t = e.target;
      if (t.tagName === 'LABEL' && t.htmlFor) t = doc.getElementById(t.htmlFor) || t;
      const ctrl = t.closest ? (t.matches?.(CTRL_SEL) ? t : t.closest(CTRL_SEL)) : t;
      if (!ctrl || isPopupEl(ctrl)) return;
      e.preventDefault(); e.stopPropagation();
      const data = getLiveData();
      const val = pickKey === 'idNo' ? data.idNo : pickValForKey(pickKey, data);
      if (!val) setStatus('এই ঘরে বসানোর মতো তথ্য নেই।', 'warn');
      else if (isCustomDropdown(ctrl)) {
        const { key } = classifyInput(ctrl, doc);
        await setCustomDropdown(ctrl, doc, key || pickKey, pickValForKey(key || pickKey, data) || val);
        setStatus('✓ ড্রপডাউনে বসানো হয়েছে।', 'ok');
      } else if (ctrl.tagName === 'SELECT') {
        const { key } = classifyInput(ctrl, doc);
        setNativeSelect(ctrl, key || pickKey, pickValForKey(key || pickKey, data) || val);
        setStatus('✓ সিলেক্ট করা হয়েছে।', 'ok');
      } else {
        const f = pickKey === 'dob' ? fmtDateForEl(ctrl, data.dobObj, val) : val;
        if (f !== '__FP__') setInputVal(ctrl, f);
        setStatus('✓ নির্বাচিত ঘরে বসানো হয়েছে।', 'ok');
      }
      pickKey = null; root.querySelectorAll('.nb6-pk').forEach((b) => b.classList.remove('on'));
      refreshMembers();
    };
    const bindDocListeners = () => {
      const docs = [D];
      D.querySelectorAll('iframe').forEach((fr) => { try { if (fr.contentDocument) docs.push(fr.contentDocument); } catch {} });
      docs.forEach((doc) => { if (!attachedDocs.has(doc)) { doc.addEventListener('click', onDocClick, true); attachedDocs.add(doc); } });
    };
    bindDocListeners();

    const makeDrag = (el, handle, onTap) => {
      let down = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
      handle.onpointerdown = (e) => {
        if (handle === $('nb6-hdr') && e.target.closest('button')) return;
        down = true; moved = false; sx = e.clientX; sy = e.clientY;
        const r = el.getBoundingClientRect(); ox = r.left; oy = r.top;
        el.style.right = el.style.bottom = 'auto'; el.style.left = ox + 'px'; el.style.top = oy + 'px';
        handle.setPointerCapture?.(e.pointerId);
      };
      handle.onpointermove = (e) => {
        if (!down) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        const r = el.getBoundingClientRect();
        el.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, ox + dx)) + 'px';
        el.style.top = Math.max(4, Math.min(innerHeight - 40, oy + dy)) + 'px';
      };
      handle.onpointerup = () => { if (down && !moved && onTap) onTap(); down = false; };
    };
    makeDrag(card, $('nb6-hdr'));
    const grip = $('nb6-grip');
    const HKEY = 'nb6-height';
    const setMini = (mini) => {
      card.classList.toggle('mini', mini);
      $('nb6-more').textContent = mini ? '▾' : '▴';
      let h = 0;
      try { localStorage.setItem('nb6-full', mini ? '' : '1'); h = +localStorage.getItem(HKEY); } catch {}
      card.style.height = !mini && h ? h + 'px' : '';
    };
    let full = false;
    try { full = localStorage.getItem('nb6-full') === '1'; } catch {}
    setMini(!full);
    $('nb6-more').onclick = () => setMini(!card.classList.contains('mini'));
    grip.onpointerdown = (e) => {
      e.preventDefault();
      const r = card.getBoundingClientRect(), sy = e.clientY;
      grip.setPointerCapture?.(e.pointerId);
      grip.onpointermove = (ev) => { card.style.height = Math.max(150, Math.min(innerHeight - r.top - 4, r.height + ev.clientY - sy)) + 'px'; };
      grip.onpointerup = grip.onpointercancel = () => {
        grip.onpointermove = null;
        try { localStorage.setItem(HKEY, parseInt(card.style.height, 10) || ''); } catch {}
      };
    };
    grip.ondblclick = () => { card.style.height = ''; try { localStorage.removeItem(HKEY); } catch {} };
    makeDrag(pill, pill, () => { pill.style.display = 'none'; card.style.display = 'flex'; setTimeout(refreshMembers, 30); bindDocListeners(); watch(true); });
    $('nb6-min').onclick = () => { watch(false); card.classList.add('nb6-exit'); setTimeout(() => { card.style.display = 'none'; card.classList.remove('nb6-exit'); pill.style.display = 'block'; }, 120); };
    $('nb6-cls').onclick = () => { watch(false); card.classList.add('nb6-exit'); setTimeout(() => { card.style.display = 'none'; card.classList.remove('nb6-exit'); pill.style.display = 'none'; }, 120); pickKey = null; };

    window._nb6Toggle = () => {
      const open = card.style.display === 'none';
      card.style.display = open ? 'flex' : 'none';
      pill.style.display = 'none';
      watch(open);
      if (open) { card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; setTimeout(refreshMembers, 30); bindDocListeners(); }
    };
    window._nb6Cleanup = () => {
      attachedDocs.forEach((doc) => { try { doc.removeEventListener('click', onDocClick, true); } catch {} });
      clearTimeout(debounceTimer);
      watch(false);
      root.remove();
    };

    // Watch for SPA/React forms, but only while the panel is open and only when new fields appear.
    let scanTimer = null;
    const WATCH_SEL = CTRL_SEL + ',input[type=radio],iframe';
    const formObserver = new MutationObserver((records) => {
      if (scanTimer) return;
      const relevant = records.some((rec) => {
        if (root.contains(rec.target)) return false;
        for (const n of rec.addedNodes) if (n.nodeType === 1 && !root.contains(n) && (n.matches(WATCH_SEL) || n.querySelector(WATCH_SEL))) return true;
        return false;
      });
      if (!relevant) return;
      scanTimer = setTimeout(() => { scanTimer = null; try { bindDocListeners(); refreshMembers(); } catch {} }, 400);
    });
    const watch = (on) => {
      formObserver.disconnect();
      clearTimeout(scanTimer); scanTimer = null;
      if (on) try { formObserver.observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch {}
    };
    watch(true);

    setTimeout(refreshMembers, 30);
  } catch (err) {
    alert('NID/BC Filler v7.2 error: ' + err);
  }
})();
