package jamendo

var skinMusicTags = map[string]string{
	"Стандартный":          "pop rock indie electronic",
	"Классический Spotify": "pop rock indie electronic",
	"Неоновая Ночь":        "electronic synthwave cyberpunk techno",
	"Ретро Волны":          "synthwave electronic retro 80s",
	"Минимализм":           "ambient minimal piano classical",
	"Космос":               "ambient electronic space soundtrack",
	"Закат":                "chillout lounge downtempo acoustic",
	"Броня гения":          "rock electronic metal industrial",
	"Ночной паутинщик":     "rock electronic alternative indie",
	"Бейкер-стрит":         "classical jazz acoustic instrumental",
	"Викинги":              "folk epic ambient soundtrack",
	"Железный трон":        "orchestral cinematic epic soundtrack",
	"Звёздный флот":        "electronic space ambient soundtrack",
	"Менталист":            "jazz acoustic instrumental ambient",
	"Косплей":              "anime jpop electronic dance",
}

var skinMusicFallback = map[string]string{
	"Стандартный":          "pop rock",
	"Классический Spotify": "pop rock",
	"Неоновая Ночь":        "electronic",
	"Ретро Волны":          "electronic",
	"Минимализм":           "ambient",
	"Космос":               "ambient electronic",
	"Закат":                "chillout",
	"Броня гения":          "rock",
	"Ночной паутинщик":     "rock",
	"Бейкер-стрит":         "jazz",
	"Викинги":              "folk",
	"Железный трон":        "orchestral",
	"Звёздный флот":        "electronic",
	"Менталист":            "jazz",
	"Косплей":              "electronic",
}

func TagsForSkin(skinName string) (primary, fallback string) {
	primary = skinMusicTags[skinName]
	if primary == "" {
		primary = "pop rock indie"
	}
	fallback = skinMusicFallback[skinName]
	if fallback == "" {
		fallback = "pop rock"
	}
	return primary, fallback
}
