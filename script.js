// ===== DOM references =====
const cityInput = document.getElementById("cityInput");
const searchBtn = document.getElementById("searchBtn");
const loadingEl = document.getElementById("loading");
const errorEl = document.getElementById("error");
const heroEl = document.getElementById("hero");
const statsEl = document.getElementById("stats");
const forecastSection = document.getElementById("forecastSection");
const forecastList = document.getElementById("forecastList");
const unitToggle = document.getElementById("unitToggle");
const historyEl = document.getElementById("history");


let lastData = null;        
let lastPlace = null;       
let useFahrenheit = false;  

function toUnit(celsius) {
  if (useFahrenheit) return Math.round((celsius * 9) / 5 + 32);
  return Math.round(celsius);
}

function unitSymbol() {
  return useFahrenheit ? "°F" : "°C";
}

async function getCoordinates(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    city
  )}&count=1&language=en&format=json`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.results || data.results.length === 0) {
    return null;
  }
  return data.results[0];
}

async function getWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code,uv_index_max&timezone=auto`;
  const res = await fetch(url);
  const data = await res.json();
  return data;
}

function getWeatherDescription(code) {
  if (code === 0) return { desc: "Clear sky", icon: "☀️" };
  if ([1, 2, 3].includes(code)) return { desc: "Partly cloudy", icon: "⛅" };
  if ([45, 48].includes(code)) return { desc: "Foggy", icon: "🌫️" };
  if ([51, 53, 55].includes(code)) return { desc: "Drizzle", icon: "🌦️" };
  if ([61, 63, 65].includes(code)) return { desc: "Rain", icon: "🌧️" };
  if ([71, 73, 75].includes(code)) return { desc: "Snow", icon: "❄️" };
  if ([80, 81, 82].includes(code)) return { desc: "Rain showers", icon: "🌦️" };
  if (code === 95) return { desc: "Thunderstorm", icon: "⛈️" };
  return { desc: "Unknown", icon: "❓" };
}

function getUvLabel(uv) {
  if (uv == null) return "N/A";
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very High";
  return "Extreme";
}

function displayCurrentWeather(data, cityName, country) {
  const current = data.current;
  const { desc, icon } = getWeatherDescription(current.weather_code);
  const uvMax = data.daily.uv_index_max[0];

  const iconEl = document.getElementById("heroIcon");
  iconEl.textContent = icon;
  iconEl.className = "hero-icon " + getIconAnimationClass(current.weather_code);

  document.getElementById("cityName").textContent = `${cityName}, ${country}`;
  document.getElementById("temp").textContent = `${toUnit(
    current.temperature_2m
  )}${unitSymbol()}`;
  document.getElementById("desc").textContent = desc;
  document.getElementById(
    "humidity"
  ).textContent = `${current.relative_humidity_2m}%`;
  document.getElementById("wind").textContent = `${Math.round(
    current.wind_speed_10m
  )} km/h`;
  document.getElementById("uv").textContent = getUvLabel(uvMax);

  heroEl.hidden = false;
  statsEl.hidden = false;
}

function getIconAnimationClass(code) {
  if (code === 0) return "anim-spin";            // sun spins
  if ([61, 63, 65, 80, 81, 82].includes(code)) return "anim-bounce"; // rain bounces
  return "anim-pulse";                           // everything else pulses gently
}

function displayForecast(daily) {
  forecastList.innerHTML = "";

  for (let i = 0; i < 5; i++) {
    const dateStr = daily.time[i];
    const dayName = new Date(dateStr).toLocaleDateString("en-US", {
      weekday: "long",
    });
    const { icon } = getWeatherDescription(daily.weather_code[i]);
    const high = toUnit(daily.temperature_2m_max[i]);
    const low = toUnit(daily.temperature_2m_min[i]);

    const row = document.createElement("div");
    row.className = "forecast-row";
    row.innerHTML = `
      <span class="forecast-day">${i === 0 ? "Today" : dayName}</span>
      <span class="forecast-icon">${icon}</span>
      <span class="forecast-temps">
        <span class="forecast-high">${high}°</span>
        <span class="forecast-low">${low}°</span>
      </span>
    `;
    forecastList.appendChild(row);
  }

  forecastSection.hidden = false;
}

function rerender() {
  if (!lastData || !lastPlace) return;
  displayCurrentWeather(lastData, lastPlace.name, lastPlace.country);
  displayForecast(lastData.daily);
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
  heroEl.hidden = true;
  statsEl.hidden = true;
  forecastSection.hidden = true;
}

function setLoading(isLoading) {
  loadingEl.hidden = !isLoading;
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem("weatherHistory")) || [];
  } catch {
    return [];
  }
}

function saveToHistory(city) {
  let history = getHistory();
  history = history.filter((c) => c.toLowerCase() !== city.toLowerCase());
  history.unshift(city);
  history = history.slice(0, 5);
  localStorage.setItem("weatherHistory", JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  const history = getHistory();
  historyEl.innerHTML = "";
  history.forEach((city) => {
    const btn = document.createElement("button");
    btn.className = "history-btn";
    btn.textContent = city;
    btn.addEventListener("click", () => {
      cityInput.value = city;
      handleSearch();
    });
    historyEl.appendChild(btn);
  });
}


async function loadPlace(place) {
  const weather = await getWeather(place.latitude, place.longitude);
  lastData = weather;
  lastPlace = { name: place.name, country: place.country };
  displayCurrentWeather(weather, place.name, place.country);
  displayForecast(weather.daily);
}

async function handleSearch() {
  const city = cityInput.value.trim();
  if (!city) {
    showError("Please enter a city name.");
    return;
  }

  errorEl.hidden = true;
  setLoading(true);

  try {
    const place = await getCoordinates(city);
    if (!place) {
      setLoading(false);
      showError(`City "${city}" not found. Try another name.`);
      return;
    }

    await loadPlace(place);
    saveToHistory(place.name);
  } catch (err) {
    showError("Something went wrong. Please try again.");
  } finally {
    setLoading(false);
  }
}


async function loadByGeolocation(lat, lon) {
  errorEl.hidden = true;
  setLoading(true);
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?latitude=${lat}&longitude=${lon}&count=1&language=en&format=json`;
    let place;
    try {
      const res = await fetch(url);
      const data = await res.json();
      place = data.results && data.results[0];
    } catch {
      place = null;
    }

    const weather = await getWeather(lat, lon);
    lastData = weather;
    const name = place ? place.name : "Your location";
    const country = place ? place.country : "";
    lastPlace = { name, country };
    displayCurrentWeather(weather, name, country);
    displayForecast(weather.daily);
  } catch (err) {
    cityInput.value = "Lagos";
    handleSearch();
  } finally {
    setLoading(false);
  }
}

function initLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => loadByGeolocation(pos.coords.latitude, pos.coords.longitude),
      () => {
        cityInput.value = "Lagos";
        handleSearch();
      },
      { timeout: 8000 }
    );
  } else {
    cityInput.value = "Lagos";
    handleSearch();
  }
}

searchBtn.addEventListener("click", handleSearch);
cityInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleSearch();
});

unitToggle.addEventListener("click", () => {
  useFahrenheit = !useFahrenheit;
  unitToggle.textContent = useFahrenheit ? "°F" : "°C";
  rerender();
});

window.addEventListener("load", () => {
  renderHistory();
  initLocation();
});
