import { useMemo, useState } from "react";
import {
  View,
  Text,
  Image,
  Modal,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";

interface GaleriaFotosProps {
  imagenes: string[] | null | undefined;
  titulo?: string;
}

const limpiarUri = (uri: unknown) => String(uri).replace(/[{}"']/g, "").trim();

function FotoCompleta({ uri, ancho }: { uri: string; ancho: number }) {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  return (
    <View style={[s.slide, { width: ancho }]}>
      {error ? (
        <View style={s.errorBox}>
          <Ionicons name="image-outline" size={40} color="#ffffff99" />
          <Text style={s.errorText}>No se pudo cargar la imagen</Text>
        </View>
      ) : (
        <>
          <Image
            source={{ uri }}
            style={s.fullImage}
            resizeMode="contain"
            onLoadEnd={() => setCargando(false)}
            onError={() => {
              setCargando(false);
              setError(true);
            }}
          />
          {cargando && (
            <ActivityIndicator
              style={StyleSheet.absoluteFill}
              size="large"
              color="#ffffff"
            />
          )}
        </>
      )}
    </View>
  );
}

export default function GaleriaFotos({
  imagenes,
  titulo = "Fotos adjuntas",
}: GaleriaFotosProps) {
  const { width } = useWindowDimensions();
  const [indiceAbierto, setIndiceAbierto] = useState<number | null>(null);
  const [indiceActual, setIndiceActual] = useState(0);

  const uris = useMemo(
    () => (imagenes ?? []).map(limpiarUri).filter((u) => u.length > 0),
    [imagenes],
  );

  if (uris.length === 0) return null;

  const abrir = (idx: number) => {
    setIndiceActual(idx);
    setIndiceAbierto(idx);
  };

  return (
    <View style={s.container}>
      <Text style={s.title}>
        {titulo} ({uris.length})
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {uris.map((uri, idx) => (
          <TouchableOpacity
            key={`${uri}-${idx}`}
            style={s.thumbCard}
            activeOpacity={0.8}
            onPress={() => abrir(idx)}
          >
            <Image source={{ uri }} style={s.thumb} resizeMode="cover" />
            <View style={s.expandIcon}>
              <Ionicons name="expand-outline" size={14} color="#ffffff" />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal
        visible={indiceAbierto !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIndiceAbierto(null)}
      >
        <View style={s.viewer}>
          <FlatList
            data={uris}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={indiceAbierto ?? 0}
            getItemLayout={(_, index) => ({
              length: width,
              offset: width * index,
              index,
            })}
            keyExtractor={(item, idx) => `${item}-${idx}`}
            onMomentumScrollEnd={(e) =>
              setIndiceActual(
                Math.round(e.nativeEvent.contentOffset.x / width),
              )
            }
            renderItem={({ item }) => <FotoCompleta uri={item} ancho={width} />}
          />

          <View style={s.viewerTopBar}>
            <Text style={s.counter}>
              {indiceActual + 1} / {uris.length}
            </Text>
            <TouchableOpacity
              style={s.closeBtn}
              onPress={() => setIndiceAbierto(null)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={26} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { marginBottom: 14 },
  title: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: 6,
  },
  thumbCard: {
    width: 140,
    height: 100,
    borderRadius: 12,
    marginRight: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLight,
  },
  thumb: { width: "100%", height: "100%" },
  expandIcon: {
    position: "absolute",
    right: 6,
    bottom: 6,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 10,
    padding: 4,
  },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)" },
  slide: { flex: 1, justifyContent: "center", alignItems: "center" },
  fullImage: { width: "100%", height: "80%" },
  viewerTopBar: {
    position: "absolute",
    top: 48,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  counter: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  closeBtn: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 20,
    padding: 6,
  },
  errorBox: { alignItems: "center", gap: 8 },
  errorText: { color: "#ffffffaa", fontSize: 14 },
});
