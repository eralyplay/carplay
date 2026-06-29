let songsList = []; // Изначально список пуст, пользователь добавляет сам
let songIndex = 0;
let isPlaying = false;
let realGpsSpeed = 0;
let map = null;
let carMarker = null;

const audio = document.getElementById('audio-player');
const playBtn = document.getElementById('btn-play');
const progressRange = document.getElementById('progress-range');
const currentTimeEl = document.getElementById('current-time');
const totalDurationEl = document.getElementById('total-duration');
const speedNumEl = document.getElementById('speed-num');
const fileUpload = document.getElementById('file-upload');
const playlistTracks = document.getElementById('playlist-tracks');
const songCountEl = document.getElementById('song-count');

// ================= МЕНЮ: ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ =================
document.querySelectorAll('.nav-item').forEach(navItem => {
    navItem.addEventListener('click', () => {
        document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
        document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
        
        navItem.classList.add('active');
        const targetScreen = navItem.getAttribute('data-target');
        document.getElementById(targetScreen).classList.add('active');

        if(targetScreen === 'screen-home' && map) {
            setTimeout(() => map.invalidateSize(), 200);
        }
    });
});

// ================= БОРТОВЫЕ ЧАСЫ И ДАТА =================
function updateClock() {
    const now = new Date();
    let hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    
    hours = hours % 12 || 12;
    const hoursStr = String(hours).padStart(2, '0');

    document.getElementById('time').innerHTML = `${hoursStr}:${minutes} <span class="ampm">${ampm}</span>`;

    const options = { weekday: 'long', month: 'numeric', day: 'numeric' };
    let dateStr = now.toLocaleDateString('ru-RU', options);
    document.getElementById('date').innerText = dateStr;
}
setInterval(updateClock, 1000);
updateClock();

// ================= НАВИГАЦИЯ, ПОГОДА И GPS =================
function initGpsSystem() {
    let defaultLat = 51.1605;
    let defaultLon = 71.4704;

    map = L.map('map', { zoomControl: false }).setView([defaultLat, defaultLon], 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    carMarker = L.marker([defaultLat, defaultLon]).addTo(map);

    if (navigator.geolocation) {
        navigator.geolocation.watchPosition(position => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;

            map.setView([lat, lon], map.getZoom());
            carMarker.setLatLng([lat, lon]);

            if (position.coords.speed !== null && position.coords.speed !== undefined) {
                let speedKmH = position.coords.speed * 3.6;
                realGpsSpeed = Math.round(speedKmH);
                if (realGpsSpeed < 1) realGpsSpeed = 0; 
            } else {
                realGpsSpeed = 0;
            }

            fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`)
                .then(res => res.json())
                .then(data => {
                    const temp = Math.round(data.current_weather.temperature);
                    document.getElementById('weather-temp').innerText = `${temp}°C`;
                    document.getElementById('weather-city').innerText = "Спутники активны";
                }).catch(() => {
                    document.getElementById('weather-city').innerText = "Навигация ОК";
                });

        }, error => {
            document.getElementById('weather-city').innerText = "GPS Отключен";
            document.getElementById('weather-temp').innerText = "--°C";
            realGpsSpeed = 0;
        }, { enableHighAccuracy: true, maximumAge: 0 });
    }
}
initGpsSystem();

setInterval(() => { speedNumEl.innerText = realGpsSpeed; }, 200);

// ================= ЗАГРУЗКА ПОЛЬЗОВАТЕЛЬСКИХ МУЗЫКАЛЬНЫХ ФАЙЛОВ =================
fileUpload.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    
    files.forEach(file => {
        const blobUrl = URL.createObjectURL(file);
        
        // Создаем дефолтный объект трека
        const trackData = {
            title: file.name.replace(/\.[^/.]+$/, ""), // Имя файла без расширения по дефолту
            artist: "Неизвестен",
            src: blobUrl,
            art: "https://via.placeholder.com/250/0a4e5c/ffffff?text=No+Art"
        };

        // Читаем метаданные MP3 через jsmediatags
        jsmediatags.read(file, {
            onSuccess: function(tag) {
                if (tag.tags.title) trackData.title = tag.tags.title;
                if (tag.tags.artist) trackData.artist = tag.tags.artist;
                
                // Проверяем наличие встроенной картинки (обложки)
                if (tag.tags.picture) {
                    const { data, format } = tag.tags.picture;
                    let base64String = "";
                    for (let i = 0; i < data.length; i++) {
                        base64String += String.fromCharCode(data[i]);
                    }
                    trackData.art = `data:${format};base64,${window.btoa(base64String)}`;
                }
                
                addTrackToSystem(trackData);
            },
            onError: function(error) {
                // Если тегов нет, добавляем с базовым именем файла
                addTrackToSystem(trackData);
            }
        });
    });
});

function addTrackToSystem(track) {
    songsList.push(track);
    songCountEl.innerText = `(${songsList.length})`;
    
    // Создаем элемент в списке
    const index = songsList.length - 1;
    const li = document.createElement('li');
    li.classList.add('song-item');
    li.setAttribute('data-index', index);
    li.innerHTML = `
        <img class="song-item-art" src="${track.art}">
        <div class="song-item-info">
            <span class="song-item-title">${track.title}</span>
            <span class="song-item-artist">${track.artist}</span>
        </div>
    `;
    
    li.addEventListener('click', () => {
        songIndex = index;
        loadSong(songsList[songIndex]);
        isPlaying = false;
        togglePlay();
        document.querySelector('[data-target="screen-player"]').click();
    });
    
    playlistTracks.appendChild(li);

    // Если это самый первый добавленный трек — загружаем его в плеер
    if (songsList.length === 1) {
        loadSong(songsList[0]);
    }
}

// ================= УПРАВЛЕНИЕ ПЛЕЕРОМ =================
function loadSong(song) {
    if(!song) return;
    document.getElementById('track-title').innerText = song.title;
    document.getElementById('track-artist').innerText = song.artist;
    document.getElementById('track-art').src = song.art;
    audio.src = song.src;
}

function togglePlay() {
    if (songsList.length === 0) return;
    if (isPlaying) {
        audio.pause();
        playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
    } else {
        audio.play().catch(err => console.log("Ошибка воспроизведения"));
        playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    }
    isPlaying = !isPlaying;
    updatePlaylistHighlight();
}

function nextSong() {
    if (songsList.length === 0) return;
    songIndex = (songIndex + 1) % songsList.length;
    loadSong(songsList[songIndex]);
    if (isPlaying) audio.play();
    updatePlaylistHighlight();
}

function prevSong() {
    if (songsList.length === 0) return;
    songIndex = (songIndex - 1 + songsList.length) % songsList.length;
    loadSong(songsList[songIndex]);
    if (isPlaying) audio.play();
    updatePlaylistHighlight();
}

audio.addEventListener('timeupdate', (e) => {
    const { duration, currentTime } = e.srcElement;
    if (duration) {
        progressRange.value = (currentTime / duration) * 100;
        let curM = Math.floor(currentTime / 60), curS = String(Math.floor(currentTime % 60)).padStart(2, '0');
        let durM = Math.floor(duration / 60), durS = String(Math.floor(duration % 60)).padStart(2, '0');
        currentTimeEl.innerText = `${curM}:${curS}`;
        totalDurationEl.innerText = `${durM}:${durS}`;
    }
});

progressRange.addEventListener('input', () => { 
    if(audio.duration) audio.currentTime = (progressRange.value / 100) * audio.duration; 
});

function updatePlaylistHighlight() {
    document.querySelectorAll('.song-item').forEach((item, idx) => {
        if(idx === songIndex && isPlaying) item.classList.add('playing');
        else item.classList.remove('playing');
    });
}

playBtn.addEventListener('click', togglePlay);
document.getElementById('btn-next').addEventListener('click', nextSong);
document.getElementById('btn-prev').addEventListener('click', prevSong);
audio.addEventListener('ended', nextSong);