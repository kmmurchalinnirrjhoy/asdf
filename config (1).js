// ============================================================
// এই ফাইলটাই আপনার একমাত্র "সেটিংস" ফাইল।
// নতুন সেমিস্টার/কোর্স যোগ করতে চাইলে শুধু এই ফাইলটা এডিট করবেন।
// ============================================================

const CONFIG = {
  // Google Cloud Console থেকে পাওয়া মান — README.md এ ধাপে ধাপে বলা আছে
  CLIENT_ID: "383900399527-i9a8uca9aubjq12efm7gatpnpc7miud8.apps.googleusercontent.com",
  API_KEY: "AIzaSyAD2vASiFcvHkFa1FdBMLUp5hvfvVoMz5c",

  // যে Google একাউন্ট দিয়ে লগইন করলে "এডমিন মোড" চালু হবে
  ADMIN_EMAIL: "fuetcse11@gmail.com",

  // Google Drive-এ যে ফোল্ডারটাকে "রুট" ধরে সব সেমিস্টার/কোর্স তার ভেতরে তৈরি হবে
  // এই ফোল্ডারটা Drive-এ বানিয়ে "Anyone with the link – Viewer" শেয়ার করে
  // তার আইডি এখানে বসাবেন (README.md-তে দেখানো আছে কিভাবে বের করবেন)
  ROOT_FOLDER_ID: "1uiFPVPqig2eXLKn1pEaT-EYhIiP1oCKq",

  // প্রতিটা কোর্সের ভেতরে এই তিনটা ভাগ থাকবে
  CATEGORIES: ["Books", "Previous Years' Questions", "Class Notes"],

  // এখানে আপনার কলেজের প্রকৃত সেমিস্টার ও কোর্সের নাম বসান
  SEMESTERS: [
    {
      name: "1st Semester",
      courses: []
    },
    {
      name: "2nd Semester",
      courses: []
    },
    {
      name: "3rd Semester",
      courses: [
		"CSE-2101: Data Structures and Algorithms",
        "CSE-2102: Object Oriented Programming",
        "CSE-2103: Digital Electronics and Pulse Technique",
		"EEE-2104: Electronic Devices and Circuits",
		"MATH-2105: Linear Algebra",
		"SS-2106: Bangladesh Studies",
		"CSE-2111: Data Structures and Algorithms Lab",
		"CSE-2112: Object Oriented Programming Lab",
		"CSE-2113: Digital Electronics and Pulse Technique",
        "EEE-2114: Electronic Devices and Circuits Lab"
	]
    },
    {
      name: "4th Semester",
      courses: []
    }
  ]
};
