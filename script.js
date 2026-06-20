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

let lastData = null;        // full weather response
let lastPlace = null;       // { name, country }
let useFahrenheit = false;  // current temperature unit

// i Convert a Celsius value to the active unit, returning a rounded number
function toUnit(celsius) {
  if (useFahrenheit) return Math.round((celsius * 9) / 5 + 32);
  return Math.round(celsius);
}

// Return the unit symbol string for the active unit
function unitSymbol() {
  return useFahrenheit ? "°F" : "°C";
}

// Get coordinates for a city name using the Open-Meteo Geocoding API
async function getCoordinates(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    city
  )}&count=1&language=en&format=json`;
  const res = await fetch(url);
  const data = await res.json();
  // No results means the city was not found
  if (!data.results || data.results.length === 0) {
    return null;
  }
  return data.results[0];
}

// Fetch current weather and 5-day forecast for given coordinates.
// We always request in Celsius and convert on the client so the unit
// toggle never needs to re-fetch.
async function getWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code,uv_index_max&timezone=auto`;
  const res = await fetch(url);
  const data = await res.json();
  return data;
}

// Convert a WMO weather code into a description and emoji icon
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

// Update the DOM with the current weather data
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

// Update the DOM with the 5-day forecast
function displayForecast(daily) {
  forecastList.innerHTML = "";

  for (let i = 0; i < 5; i++) {
    const dateStr = daily.time[i];
    // Turn the date string into a weekday name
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

// Show an error message and hide the weather panels
function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
  heroEl.hidden = true;
  statsEl.hidden = true;
  forecastSection.hidden = true;
}

// Toggle the loading message
function setLoading(isLoading) {
  loadingEl.hidden = !isLoading;
}

// ===== Search history (localStorage) =====

// Read the saved search history array from localStorage
function getHistory() {
  try {
    return JSON.parse(localStorage.getItem("weatherHistory")) || [];
  } catch {
    return [];
  }
}

// Add a city to the front of the history, keeping only the last 5 unique names
function saveToHistory(city) {
  let history = getHistory();
  // Remove any existing entry (case-insensitive) so it moves to the front
  history = history.filter((c) => c.toLowerCase() !== city.toLowerCase());
  history.unshift(city);
  history = history.slice(0, 5);
  localStorage.setItem("weatherHistory", JSON.stringify(history));
  renderHistory();
}

// Render the history as quick-access buttons under the search bar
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


// Fetch and display weather for an already-resolved place object
async function loadPlace(place) {
  const weather = await getWeather(place.latitude, place.longitude);
  lastData = weather;
  lastPlace = { name: place.name, country: place.country };
  displayCurrentWeather(weather, place.name, place.country);
  displayForecast(weather.daily);
}

// Main function triggered by the Search button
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

// ===== Geolocation bonus =====

// Reverse-friendly load: fetch weather straight from the browser's coordinates
async function loadByGeolocation(lat, lon) {
  errorEl.hidden = true;
  setLoading(true);
  try {
    // Find the nearest named place so we can show a city + country label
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
    // If geolocation weather fails, fall back to a default city
    cityInput.value = "Lagos";
    handleSearch();
  } finally {
    setLoading(false);
  }
}

// Try the browser geolocation on load, falling back to Lagos
function initLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => loadByGeolocation(pos.coords.latitude, pos.coords.longitude),
      () => {
        // User denied or it failed — show a default city instead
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

// ===== Events =====
searchBtn.addEventListener("click", handleSearch);
cityInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleSearch();
});

// Unit toggle: flip the flag, update the label, re-render cached data
unitToggle.addEventListener("click", () => {
  useFahrenheit = !useFahrenheit;
  unitToggle.textContent = useFahrenheit ? "°F" : "°C";
  rerender();
});

// On load: render saved history, then try geolocation
window.addEventListener("load", () => {
  renderHistory();
  initLocation();
});
