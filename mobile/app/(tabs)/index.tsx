import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { jamendoApi, recommendationsApi, songsApi } from "../../src/api/endpoints";
import { AddToPlaylistModal } from "../../src/components/AddToPlaylistModal";
import { PageBanner } from "../../src/components/PageBanner";
import { TrackCard } from "../../src/components/TrackCard";
import { TrackRow } from "../../src/components/TrackRow";
import { useAuthStore } from "../../src/store/useAuthStore";
import { usePlayerStore } from "../../src/store/usePlayerStore";
import { useSkinStore } from "../../src/store/useSkinStore";
import type { GenreCount, JamendoTrack, Track } from "../../src/types/api";
import { extractApiError } from "../../src/utils/format";
import { COLORS, getSkinAccent, hexWithAlpha } from "../../src/utils/theme";

const JAMENDO_BATCH = 6;

export default function HomeScreen() {
  const user = useAuthStore((s) => s.user);
  const activeSkin = useSkinStore((s) => s.activeSkin);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playJamendoTrack = usePlayerStore((s) => s.playJamendoTrack);

  const [featured, setFeatured] = useState<Track[]>([]);
  const [madeForYou, setMadeForYou] = useState<Track[]>([]);
  const [trending, setTrending] = useState<Track[]>([]);
  const [recommendations, setRecommendations] = useState<Track[]>([]);
  const [genres, setGenres] = useState<GenreCount[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [genreTracks, setGenreTracks] = useState<Track[]>([]);
  const [genreLoading, setGenreLoading] = useState(false);

  const [jamendoPool, setJamendoPool] = useState<JamendoTrack[]>([]);
  const [jamendoOffset, setJamendoOffset] = useState(0);
  const [jamendoTags, setJamendoTags] = useState("");
  const [jamendoLoading, setJamendoLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playlistTrack, setPlaylistTrack] = useState<Track | null>(null);

  const accent = getSkinAccent(activeSkin);

  const loadJamendo = useCallback(async (skinName?: string) => {
    setJamendoLoading(true);
    try {
      const res = await jamendoApi.discover({ skin: skinName, limit: 24 });
      setJamendoPool(res.tracks || []);
      setJamendoTags(res.tags || "");
      setJamendoOffset(0);
    } catch {
      // Jamendo is optional
    } finally {
      setJamendoLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [feat, mfy, trend, genreList, recs] = await Promise.all([
        songsApi.featured().catch(() => [] as Track[]),
        songsApi.madeForYou().catch(() => [] as Track[]),
        songsApi.trending().catch(() => [] as Track[]),
        songsApi.browseByGenre().catch(() => [] as GenreCount[]),
        user ? recommendationsApi.get(12).catch(() => [] as Track[]) : Promise.resolve([] as Track[]),
      ]);
      setFeatured(feat);
      setMadeForYou(mfy);
      setTrending(trend);
      setGenres(genreList);
      setRecommendations(recs);
    } catch (err) {
      setError(extractApiError(err, "Не удалось загрузить главную"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadJamendo(activeSkin?.name);
  }, [activeSkin?.name, loadJamendo]);

  const handleSelectGenre = async (genre: string) => {
    if (selectedGenre === genre) {
      setSelectedGenre(null);
      setGenreTracks([]);
      return;
    }
    setSelectedGenre(genre);
    setGenreLoading(true);
    try {
      const list = await songsApi.list({ genre, limit: 20 });
      setGenreTracks(list);
    } catch {
      setGenreTracks([]);
    } finally {
      setGenreLoading(false);
    }
  };

  const handleRotateJamendo = () => {
    if (jamendoPool.length <= JAMENDO_BATCH) {
      void loadJamendo(activeSkin?.name);
      return;
    }
    setJamendoOffset((prev) => (prev + JAMENDO_BATCH) % jamendoPool.length);
  };

  const visibleJamendo: JamendoTrack[] = [];
  if (jamendoPool.length > 0) {
    const count = Math.min(JAMENDO_BATCH, jamendoPool.length);
    for (let i = 0; i < count; i++) {
      visibleJamendo.push(jamendoPool[(jamendoOffset + i) % jamendoPool.length]);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadAll();
              void loadJamendo(activeSkin?.name);
            }}
            tintColor={accent}
          />
        }
      >
        <PageBanner
          slot="home"
          title={user ? `Привет, ${user.username}` : "LobStars"}
          subtitle="Подборки, тренды, рекомендации и открытия Jamendo"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={accent} />
          </View>
        ) : (
          <>
            {featured.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Избранное</Text>
                <FlatList
                  data={featured}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => (
                    <TrackCard
                      title={item.title}
                      subtitle={item.artist}
                      imageUrl={item.image_url}
                      isActive={currentTrack?.id === item.id}
                      onPress={() => void playTrack(item, featured)}
                    />
                  )}
                />
              </View>
            ) : null}

            {madeForYou.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Сделано для вас</Text>
                <FlatList
                  data={madeForYou}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => (
                    <TrackCard
                      title={item.title}
                      subtitle={item.artist}
                      imageUrl={item.image_url}
                      isActive={currentTrack?.id === item.id}
                      onPress={() => void playTrack(item, madeForYou)}
                    />
                  )}
                />
              </View>
            ) : null}

            {trending.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>В тренде</Text>
                <View style={styles.listBox}>
                  {trending.slice(0, 8).map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      queue={trending}
                      index={idx}
                      onAddToPlaylist={(t) => setPlaylistTrack(t)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {recommendations.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Рекомендации</Text>
                <FlatList
                  data={recommendations}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => (
                    <TrackCard
                      title={item.title}
                      subtitle={item.artist}
                      imageUrl={item.image_url}
                      isActive={currentTrack?.id === item.id}
                      onPress={() => void playTrack(item, recommendations)}
                    />
                  )}
                />
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Открытия Jamendo</Text>
                  {jamendoTags ? (
                    <Text style={styles.sectionSub} numberOfLines={1}>
                      Под настроение темы: {jamendoTags}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={handleRotateJamendo}
                  disabled={jamendoLoading}
                  style={[styles.rotateBtn, { borderColor: accent }]}
                >
                  <Ionicons name="shuffle" size={14} color={accent} />
                  <Text style={[styles.rotateText, { color: accent }]}>
                    Показать другие
                  </Text>
                </Pressable>
              </View>

              {jamendoLoading ? (
                <ActivityIndicator color={accent} style={{ marginVertical: 16 }} />
              ) : visibleJamendo.length > 0 ? (
                <FlatList
                  data={visibleJamendo}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => (
                    <TrackCard
                      title={item.name}
                      subtitle={item.artist_name}
                      imageUrl={item.image}
                      badge="Jamendo"
                      isActive={currentTrack?.id === `jamendo:${item.id}`}
                      onPress={() => void playJamendoTrack(item, visibleJamendo)}
                    />
                  )}
                />
              ) : (
                <Text style={styles.emptyText}>
                  Треки Jamendo пока недоступны (проверьте JAMENDO_CLIENT_ID на сервере).
                </Text>
              )}
            </View>

            {genres.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Жанры</Text>
                <View style={styles.genresWrap}>
                  {genres.map((g) => {
                    const active = selectedGenre === g.genre;
                    return (
                      <Pressable
                        key={g.genre}
                        onPress={() => void handleSelectGenre(g.genre)}
                        style={[
                          styles.genreChip,
                          active && {
                            backgroundColor: hexWithAlpha(accent, 0.2),
                            borderColor: accent,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.genreText,
                            active && { color: accent },
                          ]}
                        >
                          {g.genre}
                        </Text>
                        <Text style={styles.genreCount}>{g.count}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {selectedGenre ? (
                  <View style={styles.genreResults}>
                    <Text style={styles.genreHeading}>
                      Жанр: {selectedGenre}
                    </Text>
                    {genreLoading ? (
                      <ActivityIndicator color={accent} style={{ marginVertical: 12 }} />
                    ) : genreTracks.length === 0 ? (
                      <Text style={styles.emptyText}>Треков не найдено</Text>
                    ) : (
                      genreTracks.map((t) => (
                        <TrackRow
                          key={t.id}
                          track={t}
                          queue={genreTracks}
                          onAddToPlaylist={(tr) => setPlaylistTrack(tr)}
                        />
                      ))
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <AddToPlaylistModal
        track={playlistTrack}
        onClose={() => setPlaylistTrack(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    paddingBottom: 24,
  },
  loader: {
    paddingVertical: 48,
    alignItems: "center",
  },
  error: {
    color: COLORS.danger,
    marginHorizontal: 16,
    marginBottom: 12,
    fontSize: 13,
  },
  section: {
    marginBottom: 22,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 10,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionSub: {
    color: COLORS.textMuted,
    fontSize: 12,
    paddingHorizontal: 16,
    marginTop: -6,
  },
  carousel: {
    paddingHorizontal: 16,
    gap: 12,
  },
  listBox: {
    paddingHorizontal: 6,
  },
  rotateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  rotateText: {
    fontSize: 12,
    fontWeight: "700",
  },
  genresWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 8,
  },
  genreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  genreText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "600",
  },
  genreCount: {
    color: COLORS.textDim,
    fontSize: 12,
  },
  genreResults: {
    marginTop: 12,
    paddingHorizontal: 6,
  },
  genreHeading: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    paddingHorizontal: 16,
  },
});
