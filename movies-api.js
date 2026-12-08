/* =========================================
   MOVIES TONIGHT - REAL MOVIES & SERIES
   TMDB (info, posters, trailers, where-to-watch)
   + Internet Archive (free full movies, legal)
========================================= */

(function () {
    "use strict";

    // 1) Get a free key: themoviedb.org -> Settings -> API -> "API Key"
    const TMDB_KEY = "PUT_YOUR_TMDB_API_KEY_HERE";

    const API = "https://api.themoviedb.org/3";
    const IMG = "https://image.tmdb.org/t/p/w342";
    const BACKDROP = "https://image.tmdb.org/t/p/w780";

    const LANGS = {
        English: "en-US", Arabic: "ar-SA", Portuguese: "pt-BR",
        French: "fr-FR", Spanish: "es-ES", German: "de-DE",
        Italian: "it-IT", Turkish: "tr-TR", Russian: "ru-RU",
        Ukrainian: "uk-UA", Lithuanian: "lt-LT"
    };

    const REGION = (navigator.language.split("-")[1] || "US").toUpperCase();

    function tmdbLang() {
        return LANGS[localStorage.getItem("appLanguage")] || "en-US";
    }

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    async function tmdb(path, params) {
        const u = new URL(API + path);
        u.searchParams.set("api_key", TMDB_KEY);
        u.searchParams.set("language", tmdbLang());
        Object.entries(params || {}).forEach(function (kv) {
            u.searchParams.set(kv[0], kv[1]);
        });
        const r = await fetch(u);
        if (!r.ok) throw new Error("TMDB " + r.status);
        return r.json();
    }

    function normalize(r, type) {
        return {
            source: "tmdb",
            type: r.media_type || type,
            id: r.id,
            title: r.title || r.name || "",
            year: (r.release_date || r.first_air_date || "").slice(0, 4),
            rating: r.vote_average ? r.vote_average.toFixed(1) : "",
            poster: r.poster_path ? IMG + r.poster_path : null
        };
    }

    async function pages(path, params, type) {
        const res = await Promise.all([
            tmdb(path, Object.assign({ page: 1 }, params)),
            tmdb(path, Object.assign({ page: 2 }, params))
        ]);
        return res[0].results.concat(res[1].results)
            .filter(function (r) { return r.poster_path; })
            .map(function (r) { return normalize(r, type); });
    }

    async function archiveFilms() {
        const q = "collection:feature_films AND mediatype:movies";
        const url = "https://archive.org/advancedsearch.php?q=" +
            encodeURIComponent(q) +
            "&fl[]=identifier&fl[]=title&fl[]=year&rows=40&sort[]=" +
            encodeURIComponent("downloads desc") + "&output=json";
        const r = await fetch(url);
        if (!r.ok) throw new Error("Archive " + r.status);
        const j = await r.json();
        return j.response.docs.map(function (d) {
            return {
                source: "archive",
                id: d.identifier,
                title: d.title || d.identifier,
                year: d.year || "",
                rating: "",
                poster: "https://archive.org/services/img/" + d.identifier
            };
        });
    }

    /* ---------- CARDS & ROWS ---------- */

    function makeCard(item) {
        const card = el("article", "movie-card");
        const image = el("div", "movie-image");

        if (item.poster) {
            const img = el("img", "poster-img");
            img.src = item.poster;
            img.alt = item.title;
            img.loading = "lazy";
            image.appendChild(img);
        } else {
            image.appendChild(el("span", "movie-icon", "🎬"));
        }

        if (item.source === "archive") {
            image.appendChild(el("span", "movie-quality free-badge", "FREE"));
        } else if (item.rating) {
            image.appendChild(el("span", "movie-quality", "⭐ " + item.rating));
        }

        const hover = el("div", "movie-hover");
        const play = el("button", null, "▶");
        play.type = "button";
        play.setAttribute("aria-label", item.title);
        hover.appendChild(play);
        image.appendChild(hover);

        const info = el("div", "movie-info");
        info.appendChild(el("h3", null, item.title));
        info.appendChild(el("p", null, item.year || ""));

        card.appendChild(image);
        card.appendChild(info);
        card.addEventListener("click", function () { openDetails(item); });
        return card;
    }

    function makeRow(parent, label, title, loader) {
        const section = el("section", "movies");
        const header = el("div", "section-header");
        const box = el("div");
        box.appendChild(el("span", "section-label", label));
        box.appendChild(el("h2", null, title));
        header.appendChild(box);

        const list = el("div", "movie-list");
        section.appendChild(header);
        section.appendChild(list);
        parent.appendChild(section);

        let loaded = false;
        const observer = new IntersectionObserver(function (entries) {
            if (!entries[0].isIntersecting || loaded) return;
            loaded = true;
            observer.disconnect();
            loader().then(function (items) {
                if (!items.length) { section.remove(); return; }
                items.forEach(function (it) { list.appendChild(makeCard(it)); });
            }).catch(function () { section.remove(); });
        }, { rootMargin: "400px" });
        observer.observe(section);
    }

    /* ---------- DETAILS MODAL ---------- */

    const modal = el("div", "detail-modal");
    modal.id = "detailModal";
    document.body.appendChild(modal);

    function closeModal() {
        modal.classList.remove("show");
        modal.innerHTML = "";
        document.body.style.overflow = "";
    }

    modal.addEventListener("click", function (e) {
        if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && modal.classList.contains("show")) closeModal();
    });

    function frame(src) {
        const wrap = el("div", "detail-video");
        const f = document.createElement("iframe");
        f.src = src;
        f.allowFullscreen = true;
        f.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
        f.referrerPolicy = "strict-origin-when-cross-origin";
        wrap.appendChild(f);
        return wrap;
    }

    function shell(item) {
        modal.innerHTML = "";
        const box = el("div", "detail-box");
        const close = el("button", "detail-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Close");
        close.addEventListener("click", closeModal);
        box.appendChild(close);
        box.appendChild(el("h2", "detail-title", item.title));
        modal.appendChild(box);
        modal.classList.add("show");
        document.body.style.overflow = "hidden";
        return box;
    }

    async function openDetails(item) {
        const box = shell(item);

        if (item.source === "archive") {
            box.appendChild(frame("https://archive.org/embed/" + encodeURIComponent(item.id)));
            box.appendChild(el("p", "detail-meta",
                (item.year ? item.year + " • " : "") + "Free & legal • Internet Archive"));
            const a = el("a", "detail-link", "Open on Internet Archive ↗");
            a.href = "https://archive.org/details/" + encodeURIComponent(item.id);
            a.target = "_blank";
            a.rel = "noopener";
            box.appendChild(a);
            return;
        }

        const loading = el("p", "detail-meta", "Loading...");
        box.appendChild(loading);

        try {
            const lang2 = tmdbLang().slice(0, 2);
            const d = await tmdb("/" + item.type + "/" + item.id, {
                append_to_response: "videos,watch/providers",
                include_video_language: "en,null," + lang2
            });
            loading.remove();

            const trailers = (d.videos && d.videos.results || []).filter(function (v) {
                return v.site === "YouTube";
            });
            const trailer = trailers.find(function (v) { return v.type === "Trailer"; }) || trailers[0];

            if (trailer) {
                box.appendChild(frame("https://www.youtube-nocookie.com/embed/" + trailer.key));
            } else if (d.backdrop_path) {
                const bd = el("img", "detail-backdrop");
                bd.src = BACKDROP + d.backdrop_path;
                bd.alt = item.title;
                box.appendChild(bd);
            }

            const bits = [];
            if (item.year) bits.push(item.year);
            if (item.rating) bits.push("⭐ " + item.rating);
            if (d.runtime) bits.push(d.runtime + " min");
            if (d.number_of_seasons) bits.push(d.number_of_seasons + " seasons");
            if (d.genres && d.genres.length) {
                bits.push(d.genres.map(function (g) { return g.name; }).join(", "));
            }
            box.appendChild(el("p", "detail-meta", bits.join(" • ")));
            if (d.overview) box.appendChild(el("p", "detail-overview", d.overview));

            const all = d["watch/providers"] && d["watch/providers"].results || {};
            const region = all[REGION] || all.US;
            if (region) {
                const groups = [
                    ["free", "Watch free"],
                    ["ads", "Free with ads"],
                    ["flatrate", "Streaming"]
                ];
                groups.forEach(function (g) {
                    const list = region[g[0]];
                    if (!list || !list.length) return;
                    const row = el("p", "detail-providers");
                    row.appendChild(el("strong", null, g[1] + ": "));
                    row.appendChild(document.createTextNode(
                        list.map(function (p) { return p.provider_name; }).join(", ")
                    ));
                    box.appendChild(row);
                });
                if (region.link) {
                    const a = el("a", "detail-link", "Where to watch ↗");
                    a.href = region.link;
                    a.target = "_blank";
                    a.rel = "noopener";
                    box.appendChild(a);
                }
            }
        } catch (err) {
            loading.textContent = "Could not load details. Check your TMDB key and connection.";
        }
    }

    /* ---------- SEARCH ---------- */

    let searchTimer = null;
    let searchBox = null;

    function onSearch(text, moviesRows, searchSection) {
        clearTimeout(searchTimer);
        const q = text.trim();

        if (searchBox) { searchBox.remove(); searchBox = null; }

        if (!q) {
            moviesRows.style.display = "";
            return;
        }

        moviesRows.style.display = "none";

        searchTimer = setTimeout(async function () {
            try {
                const r = await tmdb("/search/multi", { query: q, include_adult: "false" });
                const items = r.results
                    .filter(function (x) {
                        return (x.media_type === "movie" || x.media_type === "tv") && x.poster_path;
                    })
                    .map(function (x) { return normalize(x); });

                if (searchBox) searchBox.remove();
                searchBox = el("section", "movies");
                const grid = el("div", "movie-grid");
                if (!items.length) {
                    grid.appendChild(el("p", "detail-meta", "No results."));
                }
                items.forEach(function (it) { grid.appendChild(makeCard(it)); });
                searchBox.appendChild(grid);
                searchSection.insertAdjacentElement("afterend", searchBox);
            } catch (e) { /* ignore */ }
        }, 450);
    }

    /* ---------- INIT ---------- */

    async function init() {
        const moviesPage = document.getElementById("moviesPage");
        const seriesPage = document.getElementById("seriesPage");
        const searchSection = document.querySelector("#moviesPage .search-section");
        if (!moviesPage || !seriesPage || !searchSection) return;

        // remove the fake placeholder rows
        document.querySelectorAll(
            "#moviesPage > .movies:not(.search-section), #seriesPage > .movies"
        ).forEach(function (s) { s.remove(); });

        const moviesRows = el("div");
        const seriesRows = el("div");
        searchSection.insertAdjacentElement("afterend", moviesRows);
        seriesPage.appendChild(seriesRows);

        // stop the old search handler and use the real one
        document.addEventListener("input", function (e) {
            if (e.target && e.target.id === "searchInput") {
                e.stopImmediatePropagation();
                onSearch(e.target.value, moviesRows, searchSection);
            }
        }, true);

        // attribution required by TMDB
        const footer = document.querySelector("footer");
        if (footer) {
            footer.appendChild(el("p", null,
                "This product uses the TMDB API but is not endorsed or certified by TMDB."));
        }

        // free & legal movies (no key needed)
        makeRow(moviesRows, "FREE", "Free Full Movies", archiveFilms);

        if (TMDB_KEY.indexOf("PUT_YOUR") === 0) {
            const warn = el("p", "detail-meta",
                "Add your TMDB API key in movies-api.js to load movies and series.");
            warn.style.padding = "0 45px";
            moviesRows.appendChild(warn);
            return;
        }

        makeRow(moviesRows, "POPULAR", "Trending Now", function () {
            return pages("/trending/movie/week", {}, "movie");
        });
        makeRow(moviesRows, "POPULAR", "Popular Movies", function () {
            return pages("/movie/popular", {}, "movie");
        });
        makeRow(moviesRows, "TOP RATED", "Top Rated Movies", function () {
            return pages("/movie/top_rated", {}, "movie");
        });

        let movieGenres = {};
        let tvGenres = {};
        try {
            const mg = await tmdb("/genre/movie/list");
            mg.genres.forEach(function (g) { movieGenres[g.id] = g.name; });
            const tg = await tmdb("/genre/tv/list");
            tg.genres.forEach(function (g) { tvGenres[g.id] = g.name; });
        } catch (e) { /* names fall back below */ }

        [[28, "Action"], [10749, "Romance"], [27, "Horror"], [35, "Comedy"],
         [18, "Drama"], [878, "Sci-Fi"], [53, "Thriller"], [12, "Adventure"],
         [16, "Animation"], [10751, "Family"]].forEach(function (g) {
            makeRow(moviesRows, "GENRE", movieGenres[g[0]] || g[1], function () {
                return pages("/discover/movie",
                    { with_genres: g[0], sort_by: "popularity.desc" }, "movie");
            });
        });

        makeRow(seriesRows, "TRENDING", "Trending Series", function () {
            return pages("/trending/tv/week", {}, "tv");
        });
        makeRow(seriesRows, "POPULAR", "Popular Series", function () {
            return pages("/tv/popular", {}, "tv");
        });
        makeRow(seriesRows, "TOP RATED", "Top Rated Series", function () {
            return pages("/tv/top_rated", {}, "tv");
        });

        [[10759, "Action & Adventure"], [18, "Drama"], [35, "Comedy"],
         [10765, "Sci-Fi & Fantasy"], [80, "Crime"], [16, "Animation"],
         [9648, "Mystery"]].forEach(function (g) {
            makeRow(seriesRows, "GENRE", tvGenres[g[0]] || g[1], function () {
                return pages("/discover/tv",
                    { with_genres: g[0], sort_by: "popularity.desc" }, "tv");
            });
        });
    }

    init();
})();
