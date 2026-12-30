/** Подписи на семи языках интерфейса Star Typing; слова радиорубки — те же, что в программе. */
export const LANGS = { ru: "Русский", uk: "Українська", en: "English", de: "Deutsch", es: "Español", fr: "Français", it: "Italiano" };
export type Lang = keyof typeof LANGS;

const RU = {
  air: "Эфир", search: "Поиск", favs: "Мои волны", skins: "Скины",
  hello: "Привет, {0}", title: "Радиорубка", subtitle: "Топ эфира, ваши волны и поиск по всему миру",
  top: "Топ эфира", topHint: "Нажмите на волну, чтобы слушать · «☆» — в «Мои волны»", refresh: "Обновить",
  waves: "Волны скина", recent: "Недавние", genres: "Жанры", all: "Все",
  placeholder: "поиск станции…", country: "Страна", language: "Язык", genre: "Жанр",
  allCountries: "(все страны)", allLangs: "(все языки)", allTags: "(все жанры)", find: "Найти",
  found: "Найдено: {0}", empty: "Станции не найдены", noFavs: "Нажмите «☆» на волне — она появится здесь",
  loading: "Загрузка частот…", errNet: "Нет связи с эфиром. Проверьте интернет.", errStream: "Не удалось открыть поток",
  onAir: "В эфире", silence: "Тишина", waitMeta: "ожидание метаданных эфира…", noMeta: "Название трека здесь недоступно",
  history: "История эфира", youtube: "Найти на YouTube", uiLang: "Язык интерфейса", asProgram: "Как в программе", close: "Закрыть",
  play: "Слушать", pause: "Пауза", next: "Следующая волна", prev: "Предыдущая волна", star: "В избранное",
};
export type Key = keyof typeof RU;

const STR: Record<Lang, Record<Key, string>> = {
  ru: RU,
  uk: {
    air: "Ефір", search: "Пошук", favs: "Мої хвилі", skins: "Скіни",
    hello: "Привіт, {0}", title: "Радіорубка", subtitle: "Топ ефіру, ваші хвилі та пошук по всьому світу",
    top: "Топ ефіру", topHint: "Натисніть на хвилю, щоб слухати · «☆» — до «Моїх хвиль»", refresh: "Оновити",
    waves: "Хвилі скіна", recent: "Нещодавні", genres: "Жанри", all: "Усі",
    placeholder: "пошук станції…", country: "Країна", language: "Мова", genre: "Жанр",
    allCountries: "(усі країни)", allLangs: "(усі мови)", allTags: "(усі жанри)", find: "Знайти",
    found: "Знайдено: {0}", empty: "Станції не знайдено", noFavs: "Натисніть «☆» на хвилі — вона з’явиться тут",
    loading: "Завантаження частот…", errNet: "Немає зв’язку з ефіром. Перевірте інтернет.", errStream: "Не вдалося відкрити потік",
    onAir: "В ефірі", silence: "Тиша", waitMeta: "очікування метаданих ефіру…", noMeta: "Назва треку тут недоступна",
    history: "Історія ефіру", youtube: "Знайти на YouTube", uiLang: "Мова інтерфейсу", asProgram: "Як у програмі", close: "Закрити",
    play: "Слухати", pause: "Пауза", next: "Наступна хвиля", prev: "Попередня хвиля", star: "В обране",
  },
  en: {
    air: "On air", search: "Search", favs: "My waves", skins: "Skins",
    hello: "Hello, {0}", title: "Radio room", subtitle: "Top stations, your waves and search across the world",
    top: "Top air", topHint: "Tap a wave to listen · “☆” adds it to My waves", refresh: "Refresh",
    waves: "Skin waves", recent: "Recent", genres: "Genres", all: "All",
    placeholder: "search station…", country: "Country", language: "Language", genre: "Genre",
    allCountries: "(all countries)", allLangs: "(all languages)", allTags: "(all genres)", find: "Search",
    found: "Found: {0}", empty: "No stations found", noFavs: "Tap “☆” on a wave and it will appear here",
    loading: "Loading frequencies…", errNet: "No connection. Check your internet.", errStream: "Could not open stream",
    onAir: "On air", silence: "Silence", waitMeta: "waiting for stream metadata…", noMeta: "Track title is not available here",
    history: "On-air history", youtube: "Find on YouTube", uiLang: "Interface language", asProgram: "Same as the program", close: "Close",
    play: "Listen", pause: "Pause", next: "Next wave", prev: "Previous wave", star: "Favorite",
  },
  de: {
    air: "On Air", search: "Suche", favs: "Meine Wellen", skins: "Skins",
    hello: "Hallo, {0}", title: "Funkraum", subtitle: "Top-Sender, deine Wellen und Suche weltweit",
    top: "Top Air", topHint: "Welle antippen zum Hören · „☆“ für Meine Wellen", refresh: "Aktualisieren",
    waves: "Skin-Wellen", recent: "Zuletzt", genres: "Genres", all: "Alle",
    placeholder: "Sender suchen…", country: "Land", language: "Sprache", genre: "Genre",
    allCountries: "(alle Länder)", allLangs: "(alle Sprachen)", allTags: "(alle Genres)", find: "Suchen",
    found: "Gefunden: {0}", empty: "Keine Sender gefunden", noFavs: "Tippe „☆“ bei einer Welle, dann erscheint sie hier",
    loading: "Frequenzen laden…", errNet: "Keine Verbindung. Prüfe das Internet.", errStream: "Stream konnte nicht geöffnet werden",
    onAir: "On Air", silence: "Stille", waitMeta: "warte auf Stream-Metadaten…", noMeta: "Titelname hier nicht verfügbar",
    history: "Sendungsverlauf", youtube: "Auf YouTube suchen", uiLang: "Oberflächensprache", asProgram: "Wie im Programm", close: "Schließen",
    play: "Hören", pause: "Pause", next: "Nächste Welle", prev: "Vorige Welle", star: "Favorit",
  },
  es: {
    air: "En directo", search: "Buscar", favs: "Mis ondas", skins: "Skins",
    hello: "Hola, {0}", title: "Sala de radio", subtitle: "Las mejores emisoras, tus ondas y búsqueda mundial",
    top: "Lo más votado", topHint: "Toca una onda para escuchar · «☆» la guarda en Mis ondas", refresh: "Actualizar",
    waves: "Ondas del skin", recent: "Recientes", genres: "Géneros", all: "Todas",
    placeholder: "buscar emisora…", country: "País", language: "Idioma", genre: "Género",
    allCountries: "(todos los países)", allLangs: "(todos los idiomas)", allTags: "(todos los géneros)", find: "Buscar",
    found: "Encontrado: {0}", empty: "No se encontraron emisoras", noFavs: "Toca «☆» en una onda y aparecerá aquí",
    loading: "Cargando frecuencias…", errNet: "Sin conexión. Comprueba internet.", errStream: "No se pudo abrir la transmisión",
    onAir: "En directo", silence: "Silencio", waitMeta: "esperando metadatos…", noMeta: "El título no está disponible aquí",
    history: "Historial de emisión", youtube: "Buscar en YouTube", uiLang: "Idioma de la interfaz", asProgram: "Como en el programa", close: "Cerrar",
    play: "Escuchar", pause: "Pausa", next: "Onda siguiente", prev: "Onda anterior", star: "Favorita",
  },
  fr: {
    air: "En direct", search: "Recherche", favs: "Mes ondes", skins: "Skins",
    hello: "Bonjour, {0}", title: "Salle radio", subtitle: "Les meilleures stations, vos ondes et la recherche mondiale",
    top: "Top antenne", topHint: "Touchez une onde pour écouter · « ☆ » l’ajoute à Mes ondes", refresh: "Actualiser",
    waves: "Ondes du skin", recent: "Récentes", genres: "Genres", all: "Toutes",
    placeholder: "chercher une station…", country: "Pays", language: "Langue", genre: "Genre",
    allCountries: "(tous les pays)", allLangs: "(toutes les langues)", allTags: "(tous les genres)", find: "Rechercher",
    found: "Trouvé : {0}", empty: "Aucune station trouvée", noFavs: "Touchez « ☆ » sur une onde, elle apparaîtra ici",
    loading: "Chargement des fréquences…", errNet: "Pas de connexion. Vérifiez internet.", errStream: "Échec de l’ouverture du flux",
    onAir: "En direct", silence: "Silence", waitMeta: "en attente des métadonnées…", noMeta: "Titre indisponible ici",
    history: "Historique d’antenne", youtube: "Chercher sur YouTube", uiLang: "Langue de l’interface", asProgram: "Comme dans le programme", close: "Fermer",
    play: "Écouter", pause: "Pause", next: "Onde suivante", prev: "Onde précédente", star: "Favori",
  },
  it: {
    air: "In onda", search: "Cerca", favs: "Le mie onde", skins: "Skin",
    hello: "Ciao, {0}", title: "Sala radio", subtitle: "Le stazioni migliori, le tue onde e la ricerca nel mondo",
    top: "Top in onda", topHint: "Tocca un’onda per ascoltare · «☆» la salva in Le mie onde", refresh: "Aggiorna",
    waves: "Onde della skin", recent: "Recenti", genres: "Generi", all: "Tutte",
    placeholder: "cerca stazione…", country: "Paese", language: "Lingua", genre: "Genere",
    allCountries: "(tutti i paesi)", allLangs: "(tutte le lingue)", allTags: "(tutti i generi)", find: "Cerca",
    found: "Trovato: {0}", empty: "Nessuna stazione trovata", noFavs: "Tocca «☆» su un’onda e apparirà qui",
    loading: "Caricamento frequenze…", errNet: "Nessuna connessione. Controlla internet.", errStream: "Impossibile aprire lo streaming",
    onAir: "In onda", silence: "Silenzio", waitMeta: "in attesa dei metadati…", noMeta: "Titolo non disponibile qui",
    history: "Cronologia", youtube: "Cerca su YouTube", uiLang: "Lingua dell’interfaccia", asProgram: "Come nel programma", close: "Chiudi",
    play: "Ascolta", pause: "Pausa", next: "Onda successiva", prev: "Onda precedente", star: "Preferita",
  },
};

export const isLang = (v: unknown): v is Lang => typeof v === "string" && v in LANGS;

export function deviceLang(): Lang {
  try {
    const code = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2);
    return isLang(code) ? code : "en";
  } catch {
    return "en";
  }
}

export const t = (lang: Lang, key: Key, arg?: string | number): string =>
  STR[lang][key].replace("{0}", () => String(arg ?? ""));
