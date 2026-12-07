<div align="center">
 
# 🎬 MFSWEB
 
### Your ticket to every screen
 
A fast, responsive movie and series discovery site built with vanilla HTML, CSS and JavaScript, powered by the TMDB API.
 
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![TMDB](https://img.shields.io/badge/API-TMDB-01B4E4)
 
[**Live Demo**](https://github.com/denzelliljuice27-png/MFSWEB/) · [**Report a Bug**](https://github.com/denzelliljuice27-png/MFSWEB/issues)
 
</div>
 
---
 
## 📸 Preview
 
<div align="center">
 
### Home page
![MFSWEB home page](https://github.com/denzelliljuice27-png/mfsweb/blob/main/docs/MFS1.PNG)
 
![MFSWEB movie details](https://github.com/denzelliljuice27-png/mfsweb/blob/main/docs/MFS2.PNG)
 
</div>
 
---
 
## ✨ Features
 
| Feature | Description |
|---|---|
| 🎞️ **Live catalogue** | Now playing, popular, upcoming, top rated and popular series |
| 🔍 **Instant search** | Debounced search across movies and series |
| 🏷️ **Genre filters** | Action, Comedy, Horror, Romance, Drama, Sci-Fi, Thriller, Fantasy |
| 📄 **Details modal** | Synopsis, ratings and key info for every title |
| ▶️ **Official trailers** | Watch YouTube trailers without leaving the site |
| 📍 **Where to watch** | Streaming availability by region (JustWatch via TMDB) |
| 🔖 **My List** | Save titles to your list, stored in your browser |
| 🕘 **Recently viewed** | Pick up where you left off |
| 📱 **Responsive design** | Works on phones, tablets and desktops |
| ♿ **Accessible** | Keyboard-friendly cards and modals, ARIA labels |
 
---
 
## 🛠️ Tech Stack
 
- **HTML5** for semantic structure
- **CSS3** for custom styling and responsive layout
- **JavaScript (ES6+)** with no frameworks or build tools
- **TMDB API** for movie and series data
- **Font Awesome** for icons
- **localStorage** for My List and recently viewed
 
---
 
## 🚀 Getting Started
 
### Prerequisites
- A modern web browser
- A free TMDB API key ([get one here](https://www.themoviedb.org/settings/api))
 
### Installation
 
1. **Clone the repository**
```bash
git clone https://github.com/YOUR-USERNAME/MFSWEB.git
cd MFSWEB
```
 
2. **Add your API key**
 
   Copy the example config file:
```bash
cp config.example.js config.js
```
   Open `config.js` and replace the placeholder with your key:
```js
const TMDB_API_KEY = "YOUR_TMDB_API_KEY";
```
 
3. **Run the site**
 
   Open `index.html` in your browser, or serve the folder locally:
```bash
npx serve
```
 
### Change the region
 
Set `WATCH_REGION` at the top of `script.js` to your country code (for example `US`, `GB`, `ZA`) to see where titles are available in your country.
 
---
 
## 📁 Project Structure
 
```
MFSWEB/
├── docs                # contains sceenshots
├── index.html          # Page structure
├── style.css           # Styling and responsive layout
├── script.js           # App logic and TMDB requests
├── config.example.js   # API key template
├── config.js           # Your local key (git-ignored)
├── screenshots/        # README images
└── README.md
```
 
---
 
## 🔒 Security Note
 
`config.js` is listed in `.gitignore` so your key is never committed. Because this is a client-side app, any key it uses can still be seen in the browser. For production, use a key you can rotate, or route requests through a small server-side proxy.
 
---
 
## 🗺️ Roadmap
 
- [ ] Pagination / infinite scroll
- [ ] Dark and light theme toggle
- [ ] Cast and crew section in the details modal
- [ ] Similar titles recommendations
 
---
 
## 🤝 Contributing
 
Contributions are welcome. Fork the repo, create a branch, and open a pull request.
 
---
 
## 📜 Credits
 
This product uses the TMDB API but is not endorsed or certified by [TMDB](https://www.themoviedb.org). Streaming availability data is provided by JustWatch via TMDB.
 
<div align="center">
 
Made with ❤️ for movie lovers.
 
</div>
