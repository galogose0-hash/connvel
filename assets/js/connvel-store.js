(function (window) {
  "use strict";

  var STORAGE_KEY = "connvel_admin_store_v1";

  var defaults = {
    novels: [
      {
        id: "putri-sang-kartografer",
        title: "Putri Sang Kartografer",
        author: "Alya Prameswari",
        genre: "Fantasi",
        type: "Novel",
        status: "Ongoing",
        chapters: 24,
        visible: true,
        poster: "assets/images/Putri-Sang-Kartografer(c).png",
        synopsis: "Seorang pembuat peta muda menemukan jalur yang tidak pernah tercatat di peta mana pun, dan rahasia lama kota pelabuhan Vharen mulai terbuka."
      }
    ],
    chapters: [
      {
        id: "putri-bab-1",
        novelId: "putri-sang-kartografer",
        number: 1,
        title: "Peta yang Hilang",
        date: "2026-10-12",
        published: true,
        content: "Hujan turun seperti benang perak di atas Vharen. Di ruang kerja sempitnya, Liora membuka gulungan peta yang tidak pernah ia lihat sebelumnya. Di tepi kertas, tinta mulai bergerak."
      },
      {
        id: "putri-bab-2",
        novelId: "putri-sang-kartografer",
        number: 2,
        title: "Hujan Pertama",
        date: "2026-10-15",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-3",
        novelId: "putri-sang-kartografer",
        number: 3,
        title: "Kota yang Tidak Bernama",
        date: "2026-10-19",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-4",
        novelId: "putri-sang-kartografer",
        number: 4,
        title: "Jejak di Tepi Dermaga",
        date: "2026-10-22",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-5",
        novelId: "putri-sang-kartografer",
        number: 5,
        title: "Pemandu Bermata Kelabu",
        date: "2026-10-26",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-6",
        novelId: "putri-sang-kartografer",
        number: 6,
        title: "Surat dari Ayah",
        date: "2026-10-29",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-7",
        novelId: "putri-sang-kartografer",
        number: 7,
        title: "Garis yang Tidak Pernah Ada",
        date: "2026-11-02",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-8",
        novelId: "putri-sang-kartografer",
        number: 8,
        title: "Lembah Bisu",
        date: "2026-11-04",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-9",
        novelId: "putri-sang-kartografer",
        number: 9,
        title: "Kompas yang Bernyanyi",
        date: "2026-11-06",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-10",
        novelId: "putri-sang-kartografer",
        number: 10,
        title: "Di Bawah Langit Utara",
        date: "2026-11-07",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-11",
        novelId: "putri-sang-kartografer",
        number: 11,
        title: "Pintu di Ujung Peta",
        date: "2026-11-08",
        published: false,
        content: ""
      },
      {
        id: "putri-bab-12",
        novelId: "putri-sang-kartografer",
        number: 12,
        title: "Putri Sang Kartografer",
        date: "2026-11-09",
        published: false,
        content: ""
      }
    ],
    authors: [
      {
        id: "alya-prameswari",
        name: "Alya Prameswari",
        penName: "Alya P.",
        genre: "Fantasi",
        background: "Alya menulis cerita fantasi yang berakar pada kota pelabuhan dan peta-peta lama. Ia percaya setiap tempat yang hilang dari peta menyimpan kisah yang belum selesai diceritakan.",
        photo: "",
        works: ["Putri Sang Kartografer"],
        visible: true
      },
      {
        id: "eris",
        name: "Eris'a",
        penName: "Eris",
        genre: "Roman, Potongan Kehidupan",
        background: "Eris'a menulis tentang pertemuan-pertemuan kecil yang mengubah hari seseorang. Ceritanya berangkat dari perjalanan lintas kota dan percakapan yang nyaris tak terdengar.",
        photo: "",
        works: ["Titik Temu di Ujung Lelah"],
        visible: true
      },
      {
        id: "sekar-ayu",
        name: "Sekar Ayu",
        penName: "Sekar",
        genre: "Fiksi Ilmiah",
        background: "Sekar menyukai cerita yang memberi ruang bagi teknologi untuk tetap terasa manusiawi. Ia menulis hari-hari biasa yang tiba-tiba menjadi luar biasa.",
        photo: "",
        works: ["Sepuluh Menit Sebelum Pulang"],
        visible: true
      }
    ],
    home: {
      spotlight: "putri-sang-kartografer",
      latest: [
        "putri-sang-kartografer"
      ],
      trending: [
        "putri-sang-kartografer"
      ]
    },
    announcements: [
      {
        id: "ann-1",
        title: "Selamat datang di halaman Pengumuman Connvel",
        body: "Halaman ini akan memuat kabar terbaru seputar Connvel, jadwal rilis, dan informasi penting lainnya untuk pembaca.\n\nNantikan pembaruan berikutnya.",
        date: "2026-11-13",
        updatedAt: "2026-11-13T10:24:00",
        visible: true
      }
    ],
    products: [],
    editorLetter: {
      title: "Surat dari Redaksi",
      body: "Halo, penjelajah cerita!\n\nMinggu ini kami memilih sebuah cerita yang mengajak kita berjalan perlahan: melihat peta, mengikuti jejak, dan akhirnya menemukan jalan pulang yang tidak pernah tercatat. Kami percaya cerita seperti ini layak dinikmati dengan sabar, satu bab demi satu bab.\n\nTerima kasih telah membaca, memberi ruang untuk setiap kisah, dan terus kembali ke Connvel. Jika kamu punya cerita yang ingin dibagikan, ruang tulis kami selalu terbuka.",
      date: "2026-11-28",
      signature: "Langlang, Owner Connvel"
    },
    editorPicks: {
      title: "Pilihan Editor & Trending",
      intro: "Dua sudut pandang untuk menemukan cerita berikutnya: satu dari meja redaksi, satu dari pembaca yang terus berbicara tentangnya.",
      editorNote: "Pilihan redaksi minggu ini: novel yang menuntun kita kembali ke tempat yang hilang dari peta.",
      trendingNote: "Cerita yang paling banyak dibaca dan diperbincangkan minggu ini.",
      closing: "Semua judul di atas bisa kamu temukan di katalog Connvel. Selamat membaca!"
    },
    submissions: [
      {
        id: "sub-1",
        name: "Nadia Prameswari",
        email: "nadia.prameswari@email.com",
        phone: "0812 3456 7890",
        novelTitle: "Langit yang Menyimpan Nama",
        chapter: "Bab 1 - Hujan di Stasiun Tua",
        message: "Cerita ini lahir dari kenangan saya tentang stasiun tempat ayah biasa menjemput. Saya ingin membagikannya dengan pembaca Connvel.",
        date: "2026-11-09T09:24:00",
        status: "baru"
      },
      {
        id: "sub-2",
        name: "Rafi Aldiansyah",
        email: "rafi.aldi@email.com",
        phone: "0857 1122 3344",
        novelTitle: "Rumah yang Tak Pernah Tidur",
        chapter: "Bab 1 - Suara di Dinding",
        message: "Saya menulis cerita horor bernuansa keluarga. Apakah Connvel menerima genre misteri dengan unsur supranatural?",
        date: "2026-11-08T18:10:00",
        status: "baru"
      },
      {
        id: "sub-3",
        name: "Sekar Ayu",
        email: "sekar.ayu@email.com",
        phone: "0821 9988 7766",
        novelTitle: "Sepuluh Menit Sebelum Pulang",
        chapter: "Bab 1 - Lampu Kuning",
        message: "Ini kumpulan cerita pendek tentang pekerja lintas kota. Saya lampirkan satu bab pembuka untuk dinilai.",
        date: "2026-11-07T11:42:00",
        status: "dibaca"
      }
    ],
    comments: [
      {
        id: "com-1",
        novelId: "putri-sang-kartografer",
        name: "Klara Mendhuta",
        message: "Tinta yang bergerak sendiri di peta Liora benar-benar bikin merinding. Menunggu bab berikutnya rasanya lama sekali!",
        date: "2026-11-09T20:15:00"
      },
      {
        id: "com-2",
        novelId: "putri-sang-kartografer",
        name: "Dimas Arya",
        message: "Vharen terasa seperti kota yang benar-benar hidup. Tidak sabar mengetahui siapa yang mengirim gulungan peta itu.",
        date: "2026-11-08T14:32:00"
      },
      {
        id: "com-3",
        novelId: "putri-sang-kartografer",
        name: "Ratri Widyaningrum",
        message: "Bacaannya tenang tapi penuh teka-teki. Teori saya: jalur yang tak tercatat itu menuju rumah masa kecil ayahnya.",
        date: "2026-11-07T09:48:00"
      }
    ]
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return clone(defaults);
      }

      var data = JSON.parse(raw);
      var announcements = Array.isArray(data.announcements)
        ? data.announcements
        : data.announcement && typeof data.announcement === "object"
          ? [Object.assign({ id: "ann-1" }, data.announcement)]
          : clone(defaults.announcements);
      return {
        novels: Array.isArray(data.novels) ? data.novels : clone(defaults.novels),
        chapters: Array.isArray(data.chapters) ? data.chapters : clone(defaults.chapters),
        authors: Array.isArray(data.authors) ? data.authors : clone(defaults.authors),
        home: Object.assign({}, defaults.home, data.home || {}),
        announcements: announcements,
        products: Array.isArray(data.products) ? data.products : clone(defaults.products),
        submissions: Array.isArray(data.submissions) ? data.submissions : clone(defaults.submissions),
        comments: Array.isArray(data.comments) ? data.comments : clone(defaults.comments),
        editorLetter: Object.assign({}, defaults.editorLetter, data.editorLetter || {}),
        editorPicks: Object.assign({}, defaults.editorPicks, data.editorPicks || {})
      };
    } catch (error) {
      return clone(defaults);
    }
  }

  function save(data) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function reset() {
    window.localStorage.removeItem(STORAGE_KEY);
    return clone(defaults);
  }

  window.ConnvelStore = {
    STORAGE_KEY: STORAGE_KEY,
    defaults: defaults,
    clone: clone,
    load: load,
    save: save,
    reset: reset
  };
})(window);
