// --- Firebase 初期化 ---
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// --- 地図表示 ---
const map = L.map('map').setView([35.68, 139.76], 5);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

// --- カラー設定 ---
const genreColors = {
  "Pop": "pink",
  "Rock": "red",
  "Jazz": "blue",
  "HipHop": "green",
  "Electronic": "purple",
  "default": "gray"
};

// --- マーカー管理 ---
let markers = [];
let lines = [];

// --- ピン追加 ---
map.on('click', function(e) {
  const lat = e.latlng.lat;
  const lng = e.latlng.lng;

  const popup = L.popup()
    .setLatLng([lat, lng])
    .setContent(`
      <div class="popup-content">
        <label>Title: <input type="text" id="title"></label>
        <label>Artist: <input type="text" id="artist"></label>
        <label>Spotify URL: <input type="text" id="url"></label>
        <label>Genre:
          <select id="genre">
            <option value="Pop">Pop</option>
            <option value="Rock">Rock</option>
            <option value="Jazz">Jazz</option>
            <option value="HipHop">HipHop</option>
            <option value="Electronic">Electronic</option>
          </select>
        </label>
        <button onclick="addMarker(${lat}, ${lng})">Add Song</button>
      </div>
    `)
    .openOn(map);
});

// --- ピン追加関数 ---
function addMarker(lat, lng) {
  const title = document.getElementById('title').value;
  const artist = document.getElementById('artist').value;
  const url = document.getElementById('url').value;
  const genre = document.getElementById('genre').value;

  if (!title || !artist || !url) { alert("Please fill all fields!"); return; }

  const color = genreColors[genre] || genreColors["default"];
  const marker = L.circleMarker([lat, lng], {color, radius:10, draggable:true}).addTo(map);
  marker.bindPopup(`
    <div style="text-align:center;">
      <strong>${title}</strong><br>
      ${artist}<br>
      <iframe src="${url}" width="300" height="80" frameborder="0" allowtransparency="true" allow="encrypted-media"></iframe>
      <br><button onclick="likeMarker('${title}','${artist}')">❤️ Like</button>
      <span id="likes-${title}">0</span>
    </div>
  `);

  markers.push({marker, genre, title, artist, timestamp: new Date()});

  // Firestoreに保存
  db.collection("pins").add({title, artist, spotifyEmbed: url, genre, lat, lng, likes: 0, timestamp: firebase.firestore.FieldValue.serverTimestamp()});

  map.closePopup();
}

// --- いいね機能 ---
function likeMarker(title, artist) {
  db.collection("pins").where("title","==",title).where("artist","==",artist)
    .get().then(snapshot => {
      snapshot.forEach(doc => doc.ref.update({likes: (doc.data().likes||0)+1}));
    });
}

// --- Firestoreリアルタイム同期 + 線描画 ---
db.collection("pins").orderBy("timestamp")
  .onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
      if (change.type === "added") {
        const data = change.doc.data();
        const color = genreColors[data.genre] || genreColors["default"];
        const marker = L.circleMarker([data.lat, data.lng], {color, radius:10, draggable:true}).addTo(map);

        marker.bindPopup(`
          <div style="text-align:center;">
            <strong>${data.title}</strong><br>
            ${data.artist}<br>
            <iframe src="${data.spotifyEmbed}" width="300" height="80" frameborder="0" allowtransparency="true" allow="encrypted-media"></iframe>
            <br><button onclick="likeMarker('${data.title}','${data.artist}')">❤️ Like</button>
            <span id="likes-${data.title}">${data.likes || 0}</span>
          </div>
        `);

        markers.push({marker, genre:data.genre, title:data.title, artist:data.artist, timestamp:data.timestamp});

        // 同ジャンル線
        markers.forEach(m => {
          if (m !== marker && m.genre === data.genre) {
            const line = L.polyline([[m.marker.getLatLng().lat,m.marker.getLatLng().lng],[marker.getLatLng().lat,marker.getLatLng().lng]], {color, weight:2}).addTo(map);
            lines.push(line);
          }
        });
      }
    });
  });

// --- フィルター ---
document.getElementById('genreFilter').addEventListener('change', function(){
  const val = this.value;
  markers.forEach(m => val==="all"||m.genre===val ? m.marker.addTo(map) : map.removeLayer(m.marker));
});

// --- タイムマシン（日付フィルター） ---
document.getElementById('dateFilter').addEventListener('change', function(){
  const selectedDate = new Date(this.value).getTime();
  markers.forEach(m => {
    const markerTime = m.timestamp ? m.timestamp.toDate().getTime() : 0;
    markerTime <= selectedDate ? m.marker.addTo(map) : map.removeLayer(m.marker);
  });

  // 線再描画
  lines.forEach(line => map.removeLayer(line));
  const visibleMarkers = markers.filter(m => m.marker._map);
  visibleMarkers.forEach((m1,i)=>{
    visibleMarkers.forEach((m2,j)=>{
      if(i<j && m1.genre===m2.genre){
        const color = genreColors[m1.genre]||genreColors["default"];
        const line = L.polyline([[m1.marker.getLatLng().lat,m1.marker.getLatLng().lng],[m2.marker.getLatLng().lat,m2.marker.getLatLng().lng]],{color,weight:2}).addTo(map);
        lines.push(line);
      }
    });
  });
});
