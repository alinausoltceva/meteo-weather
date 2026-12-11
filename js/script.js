/* Open-Meteo API */

const WEATHER_API_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_API_URL = "https://geocoding-api.open-meteo.com/v1/search";

/* Local storage */

const CITIES_STORAGE_KEY = "meteo-cities";

/* Get weather forecast by coordinates */

async function getWeatherForecast(latitude, longitude) {
    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        throw new Error("Некорректные координаты");
    }

    const params = new URLSearchParams({
        latitude: latitude,
        longitude: longitude,
        current: [
            "temperature_2m",
            "apparent_temperature",
            "wind_speed_10m",
            "weather_code"
        ].join(","),
        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min"
        ].join(","),
        forecast_days: "3",
        timezone: "auto",
        wind_speed_unit: "ms"
    });

    try {
        const response = await fetch(
            `${WEATHER_API_URL}?${params}`
        );

        if (!response.ok) {
            throw new Error(`Ошибка API: ${response.status}`);
        }

        const data = await response.json();

        if (!data.current || !data.daily) {
            throw new Error("API вернул неполные данные");
        }

        return data;

    } catch (error) {
        console.error("Не удалось получить прогноз погоды:", error);
        throw error;
    }
}


/* Weather codes */

function getWeatherInfo(code) {
    switch (code) {
        case 0:
            return { description: "Ясно", icon: "☀️" };

        case 1:
            return { description: "Преимущественно ясно", icon: "🌤️" };

        case 2:
            return { description: "Переменная облачность", icon: "⛅" };

        case 3:
            return { description: "Пасмурно", icon: "☁️" };

        case 45:
        case 48:
            return { description: "Туман", icon: "🌫️" };

        case 51:
        case 53:
        case 55:
            return { description: "Морось", icon: "🌦️" };

        case 56:
        case 57:
            return { description: "Ледяная морось", icon: "🌧️" };

        case 61:
        case 63:
        case 65:
            return { description: "Дождь", icon: "🌧️" };

        case 66:
        case 67:
            return { description: "Ледяной дождь", icon: "🌧️" };

        case 71:
        case 73:
        case 75:
        case 77:
            return { description: "Снег", icon: "❄️" };

        case 80:
        case 81:
        case 82:
            return { description: "Ливень", icon: "🌧️" };

        case 85:
        case 86:
            return { description: "Снегопад", icon: "🌨️" };

        case 95:
        case 96:
        case 99:
            return { description: "Гроза", icon: "⛈️" };

        default:
            return { description: "Нет данных", icon: "—" };
    }
}


/* Date formatting */

function formatForecastDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long"
    });
}


/* Weather data processing */

function processWeatherData(data) {
    if (
        !data ||
        !data.current ||
        !data.daily ||
        !Array.isArray(data.daily.time) ||
        !Array.isArray(data.daily.weather_code) ||
        !Array.isArray(data.daily.temperature_2m_max) ||
        !Array.isArray(data.daily.temperature_2m_min)
    ) {
        throw new Error("Некорректные данные о погоде");
    }

    const currentInfo = getWeatherInfo(data.current.weather_code);

    const current = {
        time: data.current.time,
        temperature: data.current.temperature_2m,
        feelsLike: data.current.apparent_temperature,
        windSpeed: data.current.wind_speed_10m,
        weatherCode: data.current.weather_code,
        description: currentInfo.description,
        icon: currentInfo.icon
    };

    const dayLabels = [
        "Сегодня",
        "Завтра",
        "Послезавтра"
    ];

    const forecast = data.daily.time.map((date, index) => {
        const weatherInfo = getWeatherInfo(
            data.daily.weather_code[index]
        );

        return {
            date: date,
            dateLabel: formatForecastDate(date),
            dayLabel: dayLabels[index] || formatForecastDate(date),
            temperatureMax: data.daily.temperature_2m_max[index],
            temperatureMin: data.daily.temperature_2m_min[index],
            weatherCode: data.daily.weather_code[index],
            description: weatherInfo.description,
            icon: weatherInfo.icon
        };
    });

    return {
        current: current,
        forecast: forecast
    };
}


/* Current location detection */

function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Ваш браузер не поддерживает геолокацию"));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
            },

            (error) => {
                let message;

                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        message = "Доступ к местоположению запрещён";
                        break;

                    case error.POSITION_UNAVAILABLE:
                        message = "Не удалось определить местоположение";
                        break;

                    case error.TIMEOUT:
                        message = "Время ожидания геолокации истекло";
                        break;

                    default:
                        message = "Произошла ошибка при определении местоположения";
                }

                reject(new Error(message));
            },

            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    });
}


/* Manual city selection */

async function searchCity(cityName) {
    const params = new URLSearchParams({
        name: cityName,
        count: "5",
        language: "ru",
        format: "json"
    });

    const url = `${GEOCODING_API_URL}?${params}`;
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Не удалось выполнить поиск города");
    }

    const data = await response.json();

    if (!data.results) {
        return [];
    }

    return data.results.map(city => ({
        name: city.name,
        country: city.country,
        latitude: city.latitude,
        longitude: city.longitude
    }));
}

function clearCitySuggestions() {
    while (citySuggestionsElement.firstChild) {
        citySuggestionsElement.removeChild(
            citySuggestionsElement.firstChild
        );
    }
}

function displayCitySuggestions(cities) {
    clearCitySuggestions();

    if (cities.length === 0) {
        const item = document.createElement("li");
        item.textContent = "Город не найден";
        item.classList.add("no-suggestions");

        citySuggestionsElement.appendChild(item);
        return;
    }

    cities.forEach(city => {
        const item = document.createElement("li");
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = `${city.name}, ${city.country}`;

        button.addEventListener("click", () => {
            selectedCity = city;
            cityInput.value = `${city.name}, ${city.country}`;

            clearCitySuggestions();
            formError.textContent = "";
        });

        item.appendChild(button);
        citySuggestionsElement.appendChild(item);
    });
}

/* Multiple cities support */

/* Display the list of cities */

function renderCities() {
    while (citiesListElement.firstChild) {
        citiesListElement.removeChild(citiesListElement.firstChild);
    }

    cities.forEach(city => {
        const listItem = document.createElement("li");
        const button = document.createElement("button");

        button.type = "button";
        button.classList.add("city-button");
        button.textContent = city.name;

        if (activeCity === city) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {
            selectCity(city);
        });

        listItem.appendChild(button);
        citiesListElement.appendChild(listItem);
    });
}

/* Save cities to local storage */

function saveCities() {
    const data = {
        cities: cities,
        activeCityName: activeCity ? activeCity.name : null
    };

    localStorage.setItem(
        CITIES_STORAGE_KEY,
        JSON.stringify(data)
    );
}


/* Load cities from local storage */

function loadSavedCities() {
    const savedData = localStorage.getItem(CITIES_STORAGE_KEY);

    if (!savedData) {
        return null;
    }

    try {
        const data = JSON.parse(savedData);

        if (!data || !Array.isArray(data.cities)) {
            return null;
        }

        const validCities = data.cities.filter(city =>
            city &&
            typeof city.name === "string" &&
            Number.isFinite(city.latitude) &&
            Number.isFinite(city.longitude)
        );

        if (validCities.length === 0) {
            return null;
        }

        return {
            cities: validCities,
            activeCityName: data.activeCityName
        };

    } catch (error) {
        console.error("Не удалось восстановить список городов:", error);
        return null;
    }
}


/* Select a city */

async function selectCity(city) {
    activeCity = city;

    renderCities();

    saveCities();

    await loadWeatherForLocation(city);
}


/* Add a city to the list */

async function addCity(location) {
    let city = cities.find(existingCity =>
        existingCity.name.toLowerCase() === location.name.toLowerCase()
    );

    if (!city) {
        city = location;
        cities.push(city);
    }

    await selectCity(city);
}

function handleCityInput() {
    const cityName = cityInput.value.trim();

    selectedCity = null;
    formError.textContent = "";

    clearTimeout(autocompleteTimeout);
    clearCitySuggestions();

    if (cityName.length < 2) {
        return;
    }

    autocompleteTimeout = setTimeout(async () => {
        const requestId = ++autocompleteRequestId;

        try {
            const cities = await searchCity(cityName);

            if (requestId !== autocompleteRequestId) {
                return;
            }

            if (cityInput.value.trim() !== cityName) {
                return;
            }

            displayCitySuggestions(cities);
        } catch (error) {
            if (requestId === autocompleteRequestId) {
                formError.textContent =
                    "Не удалось загрузить подсказки. Попробуйте ещё раз.";
            }

            console.error(error);
        }
    }, 300);
}


/* HTML elements */

let currentLocation = null;
let currentWeather = null;
let selectedCity = null;
let autocompleteTimeout = null;
let autocompleteRequestId = 0;
let cities = [];
let activeCity = null;

const cityDialog = document.getElementById("city-dialog");
const cityForm = document.getElementById("city-form");
const cityInput = document.getElementById("city-input");
const formError = document.getElementById("form-error");
const closeDialogButton = document.getElementById("close-dialog-button");
const refreshButton = document.getElementById("refresh-button");

const cityNameElement = document.getElementById("city-name");
const currentDateElement = document.getElementById("current-date");
const currentTemperatureElement = document.getElementById("current-temperature");
const weatherDescriptionElement = document.getElementById("weather-description");
const currentWeatherIconElement = document.getElementById("current-weather-icon");
const feelsLikeElement = document.getElementById("feels-like");
const windSpeedElement = document.getElementById("wind-speed");
const forecastListElement = document.getElementById("forecast-list");
const citySuggestionsElement = document.getElementById("city-suggestions");
const citiesListElement = document.getElementById("cities-list");
const addCityButton = document.getElementById("add-city-button");

/* Weather display */

/* Display current weather and forecast on the page */

function displayWeather(weather, location) {
    const current = weather.current;

    cityNameElement.textContent = location.name;

    currentTemperatureElement.textContent =
        `${Math.round(current.temperature)}°`;

    weatherDescriptionElement.textContent = current.description;
    currentWeatherIconElement.textContent = current.icon;

    feelsLikeElement.textContent =
        `${Math.round(current.feelsLike)}°`;

    windSpeedElement.textContent =
        `${current.windSpeed.toFixed(1)} м/с`;

    const [year, month, day] = current.time
        .split("T")[0]
        .split("-")
        .map(Number);

    currentDateElement.textContent = new Date(
        year,
        month - 1,
        day
    ).toLocaleDateString("ru-RU", {
        weekday: "long",
        day: "numeric",
        month: "long"
    });

    while (forecastListElement.firstChild) {
        forecastListElement.removeChild(forecastListElement.firstChild);
    }

    weather.forecast.forEach((day) => {
        const article = document.createElement("article");
        article.className = "forecast-day";

        const heading = document.createElement("h3");
        heading.textContent = day.dayLabel;

        const icon = document.createElement("span");
        icon.className = "forecast-icon";
        icon.textContent = day.icon;
        icon.title = day.description;

        const maxTemperature = document.createElement("p");
        maxTemperature.textContent =
            `${Math.round(day.temperatureMax)}°`;

        const minTemperature = document.createElement("span");
        minTemperature.textContent =
            `${Math.round(day.temperatureMin)}°`;

        article.append(
            heading,
            icon,
            maxTemperature,
            minTemperature
        );

        forecastListElement.appendChild(article);
    });
}


/* Dialog */

function openCityDialog(message = "") {
    formError.textContent = message;
    cityInput.value = "";
    selectedCity = null;
    clearCitySuggestions();

    if (!cityDialog.open) {
        cityDialog.showModal();
    }

    cityInput.focus();
}


/* Load weather */

async function loadWeatherForLocation(location) {
    try {
        const data = await getWeatherForecast(
            location.latitude,
            location.longitude
        );

        currentWeather = processWeatherData(data);
        currentLocation = location;

        displayWeather(currentWeather, currentLocation);

        console.log("Выбранное местоположение:", currentLocation);
        console.log("Обработанные погодные данные:", currentWeather);

    } catch (error) {
        console.error("Не удалось загрузить погоду:", error);

        openCityDialog(
            "Не удалось загрузить погоду. Попробуйте выбрать город ещё раз."
        );
    }
}


/* Handle city selection */

cityForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!selectedCity) {
        formError.textContent =
            "Выберите город из списка подсказок.";
        return;
    }

    const location = {
        name: `${selectedCity.name}, ${selectedCity.country}`,
        latitude: selectedCity.latitude,
        longitude: selectedCity.longitude
    };

    cityDialog.close();

    cityForm.reset();
    selectedCity = null;
    clearCitySuggestions();

    await addCity(location);
});


/* Handle city input */

cityInput.addEventListener("input", handleCityInput);

/* Open dialog to add a city */

addCityButton.addEventListener("click", () => {
    openCityDialog();
});


/* Close dialog */

closeDialogButton.addEventListener("click", () => {
    cityDialog.close();
});

/* Refresh weather */

refreshButton.addEventListener("click", async () => {
    if (!activeCity) {
        return;
    }

    await loadWeatherForLocation(activeCity);
});


/* Application initialization */

async function initializeApp() {
    const savedData = loadSavedCities();

    if (savedData) {
        cities = savedData.cities;

        activeCity = cities.find(city =>
            city.name === savedData.activeCityName
        ) || cities[0];

        renderCities();

        await loadWeatherForLocation(activeCity);

        return;
    }

    try {
        const coordinates = await getCurrentLocation();

        await addCity({
            name: "Текущее местоположение",
            latitude: coordinates.latitude,
            longitude: coordinates.longitude
        });

    } catch (error) {
        console.warn(error.message);

        openCityDialog(
            "Не удалось определить местоположение. Введите название города."
        );
    }
}

initializeApp();
