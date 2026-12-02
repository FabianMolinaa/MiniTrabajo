import { View } from "react-native";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "./src/theme/colors";
import { styles } from "./src/styles/AppStyles";
import { useSesion } from "./src/hooks/useSesion";
import EstadoListaRemota from "./src/components/EstadoListaRemota";
import NavegacionPrincipal from "./src/navigation/NavegacionPrincipal";
import AuthScreen from "./src/screens/AuthScreen";
import { FiltrosProvider } from "./src/context/FiltrosContext";

const MyLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accentBlue,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
    border: colors.border,
  },
};

export default function App() {
  const { session, cargandoSesion, errorSesion, cargarSesion } = useSesion();

  if (cargandoSesion || errorSesion) {
    return (
      <View style={styles.loadingContainer}>
        <EstadoListaRemota
          estado={cargandoSesion ? "cargando" : "error"}
          error={errorSesion}
          onReintentar={() => void cargarSesion()}
        >
          {null}
        </EstadoListaRemota>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <FiltrosProvider key={session?.user?.id ?? "sin-sesion"}>
        <NavigationContainer theme={MyLightTheme}>
        {session && session.user ? (
          <NavegacionPrincipal usuarioId={session.user.id} />
        ) : (
          <AuthScreen />
        )}
        </NavigationContainer>
      </FiltrosProvider>
    </SafeAreaProvider>
  );
}
