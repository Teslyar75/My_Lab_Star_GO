import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { searchApi } from "../../src/api/endpoints";
import { AddToPlaylistModal } from "../../src/components/AddToPlaylistModal";
import { PageBanner } from "../../src/components/PageBanner";
import { TrackCard } from "../../src/components/TrackCard";
import { TrackRow } from "../../src/components/TrackRow";
import { useAuthStore } from "../../src/store/useAuthStore";
import { useSkinStore } from "../../src/store/useSkinStore";
import type { SearchResponse, Track } from "../../src/types/api";
import { extractApiError, resolveMediaUrl } from "../../src/utils/format";
import { COLORS, getSkinAccent } from "../../src/utils/theme";

export default function SearchScreen() {
  const router = useRouter();
  const serverOrigin = useAuthStore((s) => s.serverOrigin);
  const activeSkin = useSkinStore((s) => s.activeSkin);
  const accent = getSkinAccent(activeSkin);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playlistTrack, setPlaylistTrack] = useState<Track | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      searchApi
        .search(trimmed)
        .then((res) => setResults(res))
        .catch((err) => setError(extractApiError(err, "Ошибка поиска")))
        .finally(() => setLoading(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  const hasAny =
    results &&
    (results.tracks.length > 0 ||
      results.albums.length > 0 ||
      results.artists.length > 0);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <PageBanner
          slot="search"
          title="Поиск"
          subtitle="Треки, альбомы и исполнители"
        />

        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={COLORS.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Введите название трека, альбома или артиста..."
            placeholderTextColor={COLORS.textDim}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={19} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 32 }} />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : !query.trim() ? (
          <View style={styles.emptyBox}>
            <Ionicons name="musical-notes-outline" size={44} color={COLORS.textDim} />
            <Text style={styles.emptyTitle}>Начните поиск</Text>
            <Text style={styles.emptySub}>
              Найдём треки, альбомы и исполнителей в вашей медиатеке
            </Text>
          </View>
        ) : !hasAny ? (
          <View style={styles.emptyBox}>
            <Ionicons name="search-outline" size={44} color={COLORS.textDim} />
            <Text style={styles.emptyTitle}>Ничего не найдено</Text>
            <Text style={styles.emptySub}>Попробуйте изменить запрос</Text>
          </View>
        ) : (
          <>
            {results.artists.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Исполнители</Text>
                <FlatList
                  data={results.artists}
                  keyExtractor={(item) => item.name}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => {
                    const uri = resolveMediaUrl(item.image_url, serverOrigin);
                    return (
                      <Pressable
                        onPress={() => setQuery(item.name)}
                        style={styles.artistCard}
                      >
                        {uri ? (
                          <Image source={{ uri }} style={styles.artistAvatar} />
                        ) : (
                          <View style={[styles.artistAvatar, styles.avatarFallback]}>
                            <Ionicons name="person" size={28} color={COLORS.textMuted} />
                          </View>
                        )}
                        <Text style={styles.artistName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.artistCount}>
                          Треков: {item.track_count}
                        </Text>
                      </Pressable>
                    );
                  }}
                />
              </View>
            ) : null}

            {results.albums.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Альбомы</Text>
                <FlatList
                  data={results.albums}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}
                  renderItem={({ item }) => (
                    <TrackCard
                      title={item.title}
                      subtitle={`${item.artist} • ${item.release_year}`}
                      imageUrl={item.image_url}
                      onPress={() => router.push(`/album/${item.id}`)}
                    />
                  )}
                />
              </View>
            ) : null}

            {results.tracks.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Треки</Text>
                <View style={styles.listBox}>
                  {results.tracks.map((track) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      queue={results.tracks}
                      onAddToPlaylist={(t) => setPlaylistTrack(t)}
                    />
                  ))}
                </View>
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
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
  },
  error: {
    color: COLORS.danger,
    marginHorizontal: 16,
    fontSize: 14,
  },
  emptyBox: {
    alignItems: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  carousel: {
    paddingHorizontal: 16,
    gap: 12,
  },
  listBox: {
    paddingHorizontal: 6,
  },
  artistCard: {
    width: 112,
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artistAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.surfaceElevated,
    marginBottom: 8,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  artistName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
  },
  artistCount: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
});
