/* ============================================================
   MFSWEB — TMDB API + Trailers + Where-to-Watch + Watch History
   ============================================================ */

// ===== CONFIGURATION =====
// TMDB_API_KEY is defined in config.js (not committed to git)
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';

// Region used for "where to watch" results (ISO 3166-1 country code)
const WATCH_REGION = 'ZA';
const PROVIDER_LOGO_URL = 'https://image.tmdb.org/t/p/w92';

let allMovies = [];
let allSeries = [];
let activeGenre = "All";
let searchTerm = "";
let isLoading = false;
let watchHistory = [];

// ===== LOCAL STORAGE: MY LIST + RECENTLY VIEWED =====
const LIST_KEY = 'mfsweb_list';
const RECENT_KEY = 'mfsweb_recent';

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('Storage unavailable', e); }
}
function slim(item) {
  const { id, tmdbId, title, type, genre, genres, rating, meta, posterPath, synopsis } = item;
  return { id, tmdbId, title, type, genre, genres, rating, meta, posterPath, synopsis };
}
function addToWatchHistory(item) {
  const recent = readStore(RECENT_KEY).filter(h => h.id !== item.id);
  recent.unshift(slim(item));
  writeStore(RECENT_KEY, recent.slice(0, 24));
  renderContinueWatching();
}
function getWatchHistory() { return readStore(RECENT_KEY); }
function inList(id) { return readStore(LIST_KEY).some(i => i.id === id); }
function toggleList(item) {
  const list = readStore(LIST_KEY);
  const next = list.some(i => i.id === item.id) ? list.filter(i => i.id !== item.id) : [slim(item), ...list];
  writeStore(LIST_KEY, next);
}
function clearWatchHistory() { writeStore(LIST_KEY, []); renderHistoryPage(); }

// ===== FETCH MOVIES FROM TMDB =====

let tmdbFailures = 0;
let lastTmdbStatus = null;

async function tmdb(path, params = {}) {
  if (typeof TMDB_API_KEY === 'undefined' || !TMDB_API_KEY || TMDB_API_KEY === 'YOUR_TMDB_API_KEY') {
    const err = new Error('Missing TMDB API key');
    err.status = 401;
    throw err;
  }
  const qs = new URLSearchParams({ api_key: TMDB_API_KEY, language: 'en-US', ...params });
  // Abort after 10s so a blocked or slow network shows an error instead of loading forever
  const res = await fetch(`${TMDB_BASE_URL}${path}?${qs}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    const err = new Error(`TMDB ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function tmdbResults(path, params) {
  try {
    const data = await tmdb(path, params);
    return data.results || [];
  } catch (error) {
    console.error(`TMDB request failed (${path}):`, error);
    tmdbFailures++;
    lastTmdbStatus = error.status || 'network';
    return [];
  }
}

const fetchPopularMovies = () => tmdbResults('/movie/popular', { page: 1 });
const fetchUpcomingMovies = () => tmdbResults('/movie/upcoming', { page: 1 });
const fetchTopRatedMovies = () => tmdbResults('/movie/top_rated', { page: 1 });
const fetchNowPlayingMovies = () => tmdbResults('/movie/now_playing', { page: 1 });
const fetchPopularSeries = () => tmdbResults('/tv/popular', { page: 1 });
const searchMovies = query => tmdbResults('/search/movie', { query, page: 1 });
const searchSeries = query => tmdbResults('/search/tv', { query, page: 1 });

async function getMovieDetails(id) {
  try { return await tmdb(`/movie/${id}`); } catch (error) { console.error(error); return null; }
}
async function getSeriesDetails(id) {
  try { return await tmdb(`/tv/${id}`); } catch (error) { console.error(error); return null; }
}

// ===== SAFETY HELPER =====
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// ===== TRAILERS & WHERE TO WATCH =====

function tmdbType(item) {
  return item.type === 'movie' ? 'movie' : 'tv';
}

// Returns a YouTube video key for the best trailer, or null
async function fetchTrailerKey(item) {
  try {
    const res = await fetch(`${TMDB_BASE_URL}/${tmdbType(item)}/${item.tmdbId}/videos?api_key=${TMDB_API_KEY}&language=en-US&include_video_language=en,null`);
    if (!res.ok) return null;
    const data = await res.json();
    const videos = (data.results || []).filter(v => v.site === 'YouTube');
    const pick =
      videos.find(v => v.type === 'Trailer' && v.official) ||
      videos.find(v => v.type === 'Trailer') ||
      videos.find(v => v.type === 'Teaser') ||
      videos[0];
    return pick ? pick.key : null;
  } catch (error) {
    console.error('Error fetching trailer:', error);
    return null;
  }
}

// Returns { link, flatrate, rent, buy } for WATCH_REGION, or null
async function fetchWatchProviders(item) {
  try {
    const res = await fetch(`${TMDB_BASE_URL}/${tmdbType(item)}/${item.tmdbId}/watch/providers?api_key=${TMDB_API_KEY}`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data.results && data.results[WATCH_REGION]) || null;
  } catch (error) {
    console.error('Error fetching watch providers:', error);
    return null;
  }
}

function renderProviders(info) {
  const box = document.getElementById('modalProviders');
  box.textContent = '';
  if (!info) {
    box.innerHTML = '<p class="providers-empty">No streaming info for your region yet.</p>';
    return;
  }
  const groups = [
    ['Stream', info.flatrate],
    ['Rent', info.rent],
    ['Buy', info.buy]
  ];
  let any = false;
  groups.forEach(([label, list]) => {
    if (!list || !list.length) return;
    any = true;
    const row = document.createElement('div');
    row.className = 'providers-row';
    const lab = document.createElement('span');
    lab.className = 'providers-label';
    lab.textContent = label;
    row.appendChild(lab);
    list.slice(0, 6).forEach(p => {
      const img = document.createElement('img');
      img.src = `${PROVIDER_LOGO_URL}${p.logo_path}`;
      img.alt = p.provider_name;
      img.title = p.provider_name;
      img.loading = 'lazy';
      row.appendChild(img);
    });
    box.appendChild(row);
  });
  if (!any) {
    box.innerHTML = '<p class="providers-empty">Not currently streaming in your region.</p>';
    return;
  }
  if (info.link) {
    const a = document.createElement('a');
    a.href = info.link;
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'providers-link';
    a.textContent = 'See all options on TMDB →';
    box.appendChild(a);
  }
}

function openPlayerShell(item) {
  const modal = document.getElementById('videoPlayerModal');
  const player = document.getElementById('videoPlayer');

  document.getElementById('videoTitle').textContent = item.title;
  document.getElementById('videoMeta').textContent = `${item.genre} • ${item.rating} ⭐ • ${item.meta}`;
  document.getElementById('trailerEmpty').hidden = true;
  document.getElementById('videoSource').hidden = true;
  player.src = '';
  player.hidden = true;

  modal.classList.add('visible');
  document.body.style.overflow = 'hidden';
}

async function playTrailer(item) {
  if (!item) return;
  const modal = document.getElementById('videoPlayerModal');
  const player = document.getElementById('videoPlayer');

  openPlayerShell(item);

  const key = item.tmdbId ? await fetchTrailerKey(item) : null;
  if (!modal.classList.contains('visible')) return; // closed while loading

  if (key) {
    player.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0`;
    player.hidden = false;
    const link = document.getElementById('videoSource');
    link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;
    link.textContent = 'Not playing? Watch on YouTube ↗';
    link.hidden = false;
    addToWatchHistory(item);
  } else {
    document.getElementById('trailerEmpty').hidden = false;
    const link = document.getElementById('videoSource');
    link.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(item.title + ' official trailer')}`;
    link.textContent = 'Search for the trailer on YouTube ↗';
    link.hidden = false;
  }
}

function closeVideoPlayer() {
  const modal = document.getElementById('videoPlayerModal');
  if (!modal.classList.contains('visible')) return;
  modal.classList.remove('visible');
  document.getElementById('videoPlayer').src = '';
  // keep scroll locked only if another modal is still open
  if (!document.querySelector('.modal-backdrop.visible')) document.body.style.overflow = '';
}

// ===== CONVERT TMDB DATA =====

function convertMovieToCatalogItem(movie) {
  const genreMap = {
    28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy',
    80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family',
    14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
    9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie',
    53: 'Thriller', 10752: 'War', 37: 'Western'
  };
  
  const primaryGenre = movie.genre_ids && movie.genre_ids.length > 0 ? 
    (genreMap[movie.genre_ids[0]] || 'Unknown') : 'Unknown';
  
  return {
    id: `movie_${movie.id}`,
    tmdbId: movie.id,
    title: movie.title,
    genre: primaryGenre,
    rating: movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A',
    meta: movie.release_date ? movie.release_date.substring(0, 4) : 'Unknown',
    gradient: getRandomGradient(),
    icon: getRandomIcon(),
    synopsis: movie.overview || 'No synopsis available.',
    genres: (movie.genre_ids || []).map(id => genreMap[id]).filter(Boolean),
    posterPath: movie.poster_path,
    backdropPath: movie.backdrop_path,
    type: 'movie'
  };
}

function convertSeriesToCatalogItem(series) {
  const genreMap = {
    10759: 'Action', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
    99: 'Documentary', 18: 'Drama', 10751: 'Family', 10762: 'Kids',
    9648: 'Mystery', 10763: 'News', 10764: 'Reality', 10765: 'Sci-Fi',
    10766: 'Soap', 10767: 'Talk', 10768: 'War', 37: 'Western'
  };
  
  const primaryGenre = series.genre_ids && series.genre_ids.length > 0 ? 
    (genreMap[series.genre_ids[0]] || 'Unknown') : 'Unknown';
  
  return {
    id: `series_${series.id}`,
    tmdbId: series.id,
    title: series.name,
    genre: primaryGenre,
    rating: series.vote_average ? series.vote_average.toFixed(1) : 'N/A',
    meta: series.first_air_date ? series.first_air_date.substring(0, 4) : 'Unknown',
    gradient: getRandomGradient(),
    icon: getRandomIcon(),
    synopsis: series.overview || 'No synopsis available.',
    genres: (series.genre_ids || []).flatMap(id => id === 10765 ? ['Sci-Fi', 'Fantasy'] : [genreMap[id]]).filter(Boolean),
    posterPath: series.poster_path,
    backdropPath: series.backdrop_path,
    type: 'series'
  };
}

// ===== HELPER FUNCTIONS =====

function getRandomGradient() {
  const gradients = [
    'linear-gradient(150deg, #1c2b4a, #0b0d12)',
    'linear-gradient(150deg, #4a1c1c, #0b0d12)',
    'linear-gradient(150deg, #2a1c4a, #0b0d12)',
    'linear-gradient(150deg, #4a3a1c, #0b0d12)',
    'linear-gradient(150deg, #4a1c3a, #0b0d12)',
    'linear-gradient(150deg, #1c4a3a, #0b0d12)',
    'linear-gradient(150deg, #3a2a1c, #0b0d12)',
    'linear-gradient(150deg, #1c2a3a, #0b0d12)',
    'linear-gradient(150deg, #2a3a1c, #0b0d12)',
    'linear-gradient(150deg, #1c1c3a, #0b0d12)'
  ];
  return gradients[Math.floor(Math.random() * gradients.length)];
}

function getRandomIcon() {
  const icons = [
    'fa-film', 'fa-video', 'fa-clapperboard', 'fa-ticket',
    'fa-camera', 'fa-play-circle', 'fa-tv', 'fa-meteor',
    'fa-skull', 'fa-city', 'fa-crosshairs', 'fa-sun',
    'fa-atom', 'fa-crown', 'fa-bicycle', 'fa-mug-hot',
    'fa-fan', 'fa-guitar', 'fa-champagne-glasses'
  ];
  return icons[Math.floor(Math.random() * icons.length)];
}

// ===== LOAD INITIAL DATA =====

function showError(message) {
  const banner = document.getElementById('errorBanner');
  banner.querySelector('.error-text').textContent = message;
  banner.hidden = false;
}

function hideError() {
  document.getElementById('errorBanner').hidden = true;
}

async function loadInitialData() {
  isLoading = true;
  searchTerm = '';
  document.getElementById('searchInput').value = '';
  hideError();
  showLoading(true);
  tmdbFailures = 0;

  try {
    const [popularMovies, upcomingMovies, topRatedMovies, nowPlayingMovies, popularSeries] = await Promise.all([
      fetchPopularMovies(),
      fetchUpcomingMovies(),
      fetchTopRatedMovies(),
      fetchNowPlayingMovies(),
      fetchPopularSeries()
    ]);

    if (tmdbFailures >= 5) {
      showError(lastTmdbStatus === 401
        ? 'TMDB API key is missing or invalid. Check config.js is uploaded and holds a valid key.'
        : 'Could not reach TMDB. Check your connection and try again.');
    }

    const allMovieResults = [...nowPlayingMovies, ...popularMovies, ...upcomingMovies, ...topRatedMovies];
    const uniqueMovies = Array.from(
      new Map(allMovieResults.map(movie => [movie.id, movie])).values()
    );

    allMovies = uniqueMovies.map(convertMovieToCatalogItem);
    allSeries = popularSeries.map(convertSeriesToCatalogItem);

    render();
    renderContinueWatching();
  } catch (error) {
    console.error('Error loading data:', error);
    showError('Something went wrong while loading titles. Please try again.');
  } finally {
    isLoading = false;
    showLoading(false);
  }
}

function showLoading(show) {
  const indicator = document.getElementById('loadingIndicator');
  if (indicator) {
    indicator.style.display = show ? 'block' : 'none';
  }
}

// ===== SEARCH FUNCTION =====

async function performSearch(query) {
  if (!query || query.length < 2) {
    await loadInitialData();
    return;
  }
  
  isLoading = true;
  searchTerm = query.toLowerCase();
  hideError();
  showLoading(true);
  tmdbFailures = 0;

  try {
    const [movieResults, seriesResults] = await Promise.all([
      searchMovies(query),
      searchSeries(query)
    ]);
    
    allMovies = movieResults.map(convertMovieToCatalogItem);
    allSeries = seriesResults.map(convertSeriesToCatalogItem);

    if (tmdbFailures >= 2) showError('Search failed. Check your connection and try again.');
    render();
  } catch (error) {
    console.error('Error searching:', error);
  } finally {
    isLoading = false;
    showLoading(false);
  }
}

// ===== RENDER FUNCTIONS =====

function cardHTML(item) {
  const posterUrl = item.posterPath ? `${IMAGE_BASE_URL}${item.posterPath}` : '';
  const gradient = item.gradient || 'linear-gradient(150deg, #1c2b4a, #0b0d12)';
  const icon = item.icon || 'fa-film';
  const synopsis = item.synopsis || '';
  const title = esc(item.title);

  return `
    <article class="moviecover" tabindex="0" data-genre="${esc(item.genre)}" data-id="${esc(item.id)}" aria-label="${title}">
      <div class="poster" style="background: ${gradient}">
        ${posterUrl ? `<img src="${esc(posterUrl)}" alt="${title}" loading="lazy" />` : `<i class="fas ${esc(icon)}"></i>`}
        <span class="badge">${esc(item.genre)}</span>
        <div class="play-overlay"><i class="fas fa-play"></i></div>
      </div>
      <div class="tear-line"></div>
      <div class="cover-info">
        <h3>${title}</h3>
        <div class="meta-row">
          <span class="rating"><i class="fas fa-star"></i> ${esc(item.rating)}</span>
          <span>${esc(item.meta)}</span>
        </div>
        <p>${esc(synopsis.substring(0, 120))}${synopsis.length > 120 ? '...' : ''}</p>
        <button class="details-link">View details →</button>
      </div>
    </article>
  `;
}

function render() {
  renderGroup("movieGrid", "movieCount", "movieEmpty", allMovies);
  renderGroup("seriesGrid", "seriesCount", "seriesEmpty", allSeries);
}

function renderGroup(gridId, countId, emptyId, items) {
  const filtered = items.filter(item => {
    const genreMatch = activeGenre === "All" ||
      (item.genres && item.genres.length ? item.genres.includes(activeGenre) : item.genre === activeGenre);
    const searchMatch = item.title.toLowerCase().includes(searchTerm);
    return genreMatch && searchMatch;
  });

  const grid = document.getElementById(gridId);
  
  if (filtered.length === 0) {
    grid.innerHTML = '';
    document.getElementById(emptyId).style.display = "block";
  } else {
    grid.innerHTML = filtered.map(cardHTML).join("");
    document.getElementById(emptyId).style.display = "none";
  }
  
  document.getElementById(countId).textContent = `${filtered.length} title${filtered.length === 1 ? "" : "s"}`;

  grid.querySelectorAll(".moviecover").forEach(card => {
    card.addEventListener("click", () => openModal(card.dataset.id));
    card.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(card.dataset.id); }
    });
  });
}

function findCatalogItem(id) {
  return [...allMovies, ...allSeries].find(i => i.id === id) || null;
}

// ===== RECENTLY VIEWED + MY LIST =====

function bindCards(grid) {
  grid.querySelectorAll('.moviecover').forEach(card => {
    card.addEventListener('click', () => openModal(card.dataset.id));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(card.dataset.id); }
    });
  });
}

function renderContinueWatching() {
  const section = document.getElementById('continueWatchingSection');
  const history = getWatchHistory();
  section.style.display = history.length ? 'block' : 'none';
  if (!history.length) return;
  document.getElementById('continueCount').textContent = `${history.length} title${history.length === 1 ? '' : 's'}`;
  const grid = document.getElementById('continueGrid');
  grid.innerHTML = history.slice(0, 12).map(h => cardHTML(findCatalogItem(h.id) || h)).join('');
  bindCards(grid);
}

function renderHistoryPage() {
  const list = readStore(LIST_KEY);
  const grid = document.getElementById('historyGrid');
  document.getElementById('historyEmpty').style.display = list.length ? 'none' : 'block';
  document.getElementById('clearHistoryBtn').style.display = list.length ? 'block' : 'none';
  grid.innerHTML = list.map(cardHTML).join('');
  bindCards(grid);
}

// ===== MODAL FUNCTIONS =====

let currentModalItem = null;

async function openModal(id) {
  const item = findCatalogItem(id) || getWatchHistory().find(h => h.id === id);
  if (!item) return;
  currentModalItem = item;
  
  let details = null;
  if (item.tmdbId) {
    details = item.type === 'movie'
      ? await getMovieDetails(item.tmdbId)
      : await getSeriesDetails(item.tmdbId);
  }
  
  if (!details) {
    document.getElementById("modalTitle").textContent = item.title;
    document.getElementById("modalMeta").innerHTML =
      `<span class="rating"><i class="fas fa-star"></i> ${esc(item.rating)}</span><span>${esc(item.meta)}</span><span>${esc(item.genre)}</span>`;
    document.getElementById("modalSynopsis").textContent = item.synopsis || '';
  } else {
    document.getElementById("modalTitle").textContent = item.type === 'movie' ? details.title : details.name;
    
    const year = item.type === 'movie' ? 
      (details.release_date ? details.release_date.substring(0, 4) : 'Unknown') :
      (details.first_air_date ? details.first_air_date.substring(0, 4) : 'Unknown');
    
    const genres = details.genres ? details.genres.map(g => g.name).join(', ') : item.genre;

    document.getElementById("modalMeta").innerHTML =
      `<span class="rating"><i class="fas fa-star"></i> ${details.vote_average ? details.vote_average.toFixed(1) : 'N/A'}</span>
       <span>${esc(year)}</span>
       <span>${esc(genres)}</span>`;
    document.getElementById("modalSynopsis").textContent = details.overview || item.synopsis;
  }

  const posterEl = document.getElementById("modalPoster");
  const posterUrl = item.posterPath ? `${IMAGE_BASE_URL}${item.posterPath}` : '';
  
  if (posterUrl) {
    posterEl.innerHTML = `
      <img src="${esc(posterUrl)}" alt="${esc(item.title)}" />
      <button class="modal-close" id="modalClose" aria-label="Close details"><i class="fas fa-xmark"></i></button>
    `;
  } else {
    posterEl.style.background = item.gradient || '';
    posterEl.innerHTML = `
      <i class="fas ${esc(item.icon || 'fa-film')}"></i>
      <button class="modal-close" id="modalClose" aria-label="Close details"><i class="fas fa-xmark"></i></button>
    `;
  }

  modalBackdrop.classList.add("visible");
  document.body.style.overflow = "hidden";

  // Assign (not add) handlers so they never stack up across openings
  document.getElementById("modalClose").onclick = closeModal;
  const listBtn = document.getElementById("listBtn");
  const syncListBtn = () => {
    listBtn.innerHTML = inList(item.id)
      ? '<i class="fas fa-check"></i>&nbsp; In My List'
      : '<i class="fas fa-plus"></i>&nbsp; My List';
  };
  syncListBtn();
  listBtn.onclick = () => { toggleList(item); syncListBtn(); renderHistoryPage(); };

  document.getElementById("watchNowBtn").onclick = () => {
    closeModal();
    setTimeout(() => playTrailer(item), 300);
  };

  const providersBox = document.getElementById("modalProviders");
  providersBox.textContent = "Checking where to watch…";
  const providers = item.tmdbId ? await fetchWatchProviders(item) : null;
  if (currentModalItem === item) renderProviders(providers); // ignore if modal changed
}

function closeModal() {
  modalBackdrop.classList.remove("visible");
  currentModalItem = null;
  if (!document.querySelector('.modal-backdrop.visible')) document.body.style.overflow = "";
}

// ===== NAVIGATION FUNCTIONS =====

function showHome() {
  document.getElementById('homeSection').style.display = 'block';
  document.getElementById('movies').style.display = 'flex';
  document.getElementById('series').style.display = 'flex';
  document.getElementById('aboutPage').style.display = 'none';
  document.getElementById('historyPage').style.display = 'none';
  renderContinueWatching();
  document.querySelector('.genresearchinputcontainer').style.display = 'flex';
  document.querySelector('.chipbar').style.display = 'flex';
  document.getElementById('loadingIndicator').style.display = 'block';
  document.querySelector('.MFSmainpart').style.display = 'block';
  document.getElementById('footer').style.display = 'block';
  
  document.querySelectorAll('.navlist li').forEach(li => li.classList.remove('active'));
  document.getElementById('navHome').classList.add('active');
  
  loadInitialData();
}

function showHistory() {
  document.getElementById('homeSection').style.display = 'none';
  document.getElementById('movies').style.display = 'none';
  document.getElementById('series').style.display = 'none';
  document.getElementById('aboutPage').style.display = 'none';
  document.getElementById('historyPage').style.display = 'block';
  document.getElementById('continueWatchingSection').style.display = 'none';
  document.querySelector('.genresearchinputcontainer').style.display = 'none';
  document.querySelector('.chipbar').style.display = 'none';
  document.getElementById('loadingIndicator').style.display = 'none';
  document.querySelector('.MFSmainpart').style.display = 'none';
  document.getElementById('footer').style.display = 'block';
  
  document.querySelectorAll('.navlist li').forEach(li => li.classList.remove('active'));
  document.getElementById('navHistory').classList.add('active');
  
  renderHistoryPage();
}

function showAbout() {
  document.getElementById('homeSection').style.display = 'none';
  document.getElementById('movies').style.display = 'none';
  document.getElementById('series').style.display = 'none';
  document.getElementById('aboutPage').style.display = 'block';
  document.getElementById('historyPage').style.display = 'none';
  document.getElementById('continueWatchingSection').style.display = 'none';
  document.querySelector('.genresearchinputcontainer').style.display = 'none';
  document.querySelector('.chipbar').style.display = 'none';
  document.getElementById('loadingIndicator').style.display = 'none';
  document.querySelector('.MFSmainpart').style.display = 'none';
  document.getElementById('footer').style.display = 'block';

  document.querySelectorAll('.navlist li').forEach(li => li.classList.remove('active'));
  document.getElementById('navAbout').classList.add('active');
}

// ===== EVENT LISTENERS =====

// Navigation
document.getElementById('homeLink').addEventListener('click', showHome);
document.getElementById('navHome').addEventListener('click', showHome);
document.getElementById('navHistory').addEventListener('click', showHistory);
document.getElementById('navAbout').addEventListener('click', showAbout);
document.getElementById('footerAbout').addEventListener('click', showAbout);
// Clear My List
document.getElementById('clearHistoryBtn').addEventListener('click', () => {
  if (confirm('Remove everything from My List?')) clearWatchHistory();
});

// Search
const searchInput = document.getElementById("searchInput");
let searchTimeout;

searchInput.addEventListener("input", e => {
  clearTimeout(searchTimeout);
  const query = e.target.value.trim();
  
  searchTimeout = setTimeout(() => {
    if (query.length >= 2) {
      performSearch(query);
    } else if (query.length === 0) {
      loadInitialData();
    }
  }, 500);
});

// Retry after an error
document.getElementById('errorRetry').addEventListener('click', () => loadInitialData());

// Genre chips
document.getElementById("chipBar").addEventListener("click", e => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  activeGenre = chip.dataset.genre;
  document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c === chip));
  render();
});

// Genre dropdown
document.querySelectorAll(".dropdowncontent a").forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    const genre = link.dataset.genre;
    activeGenre = genre;
    document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.genre === genre));
    render();
    document.getElementById("movies").scrollIntoView({ behavior: "smooth" });
  });
});

// Modal
const modalBackdrop = document.getElementById("modalBackdrop");
document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", e => { if (e.target === modalBackdrop) closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

// Video Player Controls
document.getElementById('videoCloseBtn').addEventListener('click', closeVideoPlayer);
document.getElementById('videoPlayerModal').addEventListener('click', e => {
  if (e.target === document.getElementById('videoPlayerModal')) closeVideoPlayer();
});

// Keyboard shortcut for video player
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeVideoPlayer();
  }
});

// Mobile nav
const menuToggle = document.getElementById("menuToggle");
const navList = document.getElementById("navList");
menuToggle.addEventListener("click", () => {
  const open = navList.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", open);
});

// Sticky nav
const navbar = document.getElementById("navbar");
window.addEventListener("scroll", () => {
  navbar.classList.toggle("scrolled", window.scrollY > 40);
});

// Smooth scroll for nav links
document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener("click", e => {
    const target = document.querySelector(link.getAttribute("href"));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth" });
    }
  });
});

// ===== INITIALIZE =====
document.getElementById('navHome').classList.add('active');
loadInitialData();