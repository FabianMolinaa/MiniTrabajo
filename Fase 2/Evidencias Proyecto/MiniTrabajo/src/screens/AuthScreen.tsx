import { useState, useEffect } from "react";
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
  Modal,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../services/supabase";
import { solicitarCodigo2FA, verificarCodigo2FA } from "../services/auth2FA";
import { colors } from "../theme/colors";
import { styles } from "../styles/AuthStyles";
import {
  limpiarRut,
  validarRutChileno,
  formatearRutFinal,
  estandarizarTelefonoChileno,
  validarTelefonoChileno,
  validarPassword,
  ResultadoPassword,
} from "../utils/functionsAuth";

interface ErroresCampos {
  nombre?: string;
  rut?: string;
  telefono?: string;
  email?: string;
  password?: string;
}

export default function AuthScreen() {
  const [esRegistro, setEsRegistro] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [nombre, setNombre] = useState("");
  const [rut, setRut] = useState("");
  const [telefono, setTelefono] = useState("");
  const [cargando, setCargando] = useState(false);
  const [tecladoVisible, setTecladoVisible] = useState(false);

  const [errores, setErrores] = useState<ErroresCampos>({});
  const [campoEnfocado, setCampoEnfocado] = useState<string | null>(null);

  // Validación de contraseña en tiempo real
  const [estadoPassword, setEstadoPassword] = useState<ResultadoPassword>(
    validarPassword(""),
  );

  // Modal 2FA (PIN de 6 dígitos)
  const [modalPinVisible, setModalPinVisible] = useState(false);
  const [pinIngresado, setPinIngresado] = useState("");
  const [errorPin, setErrorPin] = useState<string | null>(null);
  const [cargandoPin, setCargandoPin] = useState(false);
  const [tipoOperacionPin, setTipoOperacionPin] = useState<
    "login" | "registro" | null
  >(null);
  const [segundosReenvio, setSegundosReenvio] = useState(0);
  const [reenviandoCodigo, setReenviandoCodigo] = useState(false);

  // Modal Recuperar Contraseña
  const [modalRecuperarVisible, setModalRecuperarVisible] = useState(false);
  const [emailRecuperar, setEmailRecuperar] = useState("");
  const [cargandoRecuperar, setCargandoRecuperar] = useState(false);

  // Modal Feedback General (Dark theme)
  const [modalFeedback, setModalFeedback] = useState<{
    visible: boolean;
    tipo: "error" | "exito";
    titulo: string;
    mensaje: string;
  }>({
    visible: false,
    tipo: "error",
    titulo: "",
    mensaje: "",
  });

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setTecladoVisible(true),
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setTecladoVisible(false),
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Temporizador para reenvío de código 2FA
  useEffect(() => {
    if (segundosReenvio <= 0) return;
    const interval = setInterval(() => {
      setSegundosReenvio((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [segundosReenvio]);

  const handleReenviarCodigo = async () => {
    if (segundosReenvio > 0 || reenviandoCodigo) return;
    setReenviandoCodigo(true);
    setErrorPin(null);
    const resp = await solicitarCodigo2FA(email, tipoOperacionPin ?? "login");
    setReenviandoCodigo(false);
    if (!resp.ok) {
      setErrorPin(resp.error ?? "No se pudo reenviar el código.");
    } else {
      setSegundosReenvio(60);
    }
  };

  const handleCambiarTab = (registro: boolean) => {
    setEsRegistro(registro);
    setErrores({});
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    setErrores((prev) => ({ ...prev, password: undefined }));
    if (esRegistro) {
      setEstadoPassword(validarPassword(text));
    }
  };

  const handleRutChange = (text: string) => {
    setErrores((prev) => ({ ...prev, rut: undefined }));
    const soloDigitosYk = text.replace(/[^0-9kK]/g, "").toUpperCase();
    if (soloDigitosYk.length <= 9) {
      setRut(soloDigitosYk);
    }
  };

  const handleBlurRut = () => {
    setCampoEnfocado(null);
    if (rut.length >= 8) {
      setRut(formatearRutFinal(rut));
    }
  };

  const handleTelefonoChange = (text: string) => {
    setErrores((prev) => ({ ...prev, telefono: undefined }));
    const soloNum = text.replace(/[^0-9]/g, "");
    if (soloNum.length <= 8) {
      setTelefono(soloNum);
    }
  };

  // 1. INICIAR SESIÓN: Verifica credenciales antes del PIN
  const handleLogin = async () => {
    Keyboard.dismiss();
    const nuevosErrores: ErroresCampos = {};

    if (!email.trim()) nuevosErrores.email = "Ingresa tu correo";
    if (!password.trim()) nuevosErrores.password = "Ingresa tu contraseña";

    if (Object.keys(nuevosErrores).length > 0) {
      setErrores(nuevosErrores);
      return;
    }

    setCargando(true);

    try {
      const response = await fetch(
        `${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "",
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password: password,
          }),
        },
      );

      const resData = await response.json();
      setCargando(false);

      if (!response.ok || resData.error) {
        setCargando(false);
        setModalFeedback({
          visible: true,
          tipo: "error",
          titulo: "Datos incorrectos",
          mensaje:
            "El correo o la contraseña no coinciden con ninguna cuenta registrada.",
        });
        return;
      }

      // Enviar código 2FA con Brevo a través de Supabase
      const resp2FA = await solicitarCodigo2FA(email, "login");
      setCargando(false);

      if (!resp2FA.ok) {
        setModalFeedback({
          visible: true,
          tipo: "error",
          titulo: "Verificación de seguridad",
          mensaje:
            resp2FA.error ??
            "No pudimos enviar el código de verificación a tu correo.",
        });
        return;
      }

      setTipoOperacionPin("login");
      setPinIngresado("");
      setErrorPin(null);
      setSegundosReenvio(60);
      setModalPinVisible(true);
    } catch {
      setCargando(false);
      setModalFeedback({
        visible: true,
        tipo: "error",
        titulo: "Error de conexión",
        mensaje:
          "No se pudo verificar la cuenta. Revisa tu conexión a internet.",
      });
    }
  };

  // 2. REGISTRO
  const handleRegistro = async () => {
    Keyboard.dismiss();
    const nuevosErrores: ErroresCampos = {};

    const rutLimpio = limpiarRut(rut);
    const emailNormalizado = email.trim().toLowerCase();

    if (!nombre.trim()) {
      nuevosErrores.nombre = "El nombre es obligatorio";
    } else if (nombre.trim().length > 80) {
      nuevosErrores.nombre = "El nombre puede tener como máximo 80 caracteres";
    }

    if (!rutLimpio) {
      nuevosErrores.rut = "Ingresa tu RUT";
    } else if (!validarRutChileno(rutLimpio)) {
      nuevosErrores.rut = "RUT inválido (revisa dígito verificador)";
    }

    if (!telefono.trim()) {
      nuevosErrores.telefono = "Ingresa tu número telefónico";
    } else if (!validarTelefonoChileno(telefono)) {
      nuevosErrores.telefono = "Deben ser 8 dígitos (ej: 1234 5678)";
    }

    if (!emailNormalizado) {
      nuevosErrores.email = "Ingresa tu correo electrónico";
    } else if (!/\S+@\S+\.\S+/.test(emailNormalizado)) {
      nuevosErrores.email = "Formato de correo no válido";
    }

    const checkPass = validarPassword(password);
    if (!checkPass.esValida) {
      nuevosErrores.password = "La contraseña no cumple con los requisitos";
    }

    if (Object.keys(nuevosErrores).length > 0) {
      setErrores(nuevosErrores);
      return;
    }

    // Enviar código 2FA de validación de correo con Brevo
    setCargando(true);
    const resp2FA = await solicitarCodigo2FA(email, "registro");
    setCargando(false);

    if (!resp2FA.ok) {
      setModalFeedback({
        visible: true,
        tipo: "error",
        titulo: "Verificación de seguridad",
        mensaje:
          resp2FA.error ??
          "No pudimos enviar el código de verificación para el registro.",
      });
      return;
    }

    setTipoOperacionPin("registro");
    setPinIngresado("");
    setErrorPin(null);
    setSegundosReenvio(60);
    setModalPinVisible(true);
  };

  // 3. CONFIRMAR PIN
  const handleConfirmarPin = async () => {
    if (pinIngresado.trim().length !== 6) {
      setErrorPin("Debes ingresar los 6 dígitos del código.");
      return;
    }

    setCargandoPin(true);
    setErrorPin(null);

    // Validar código contra Supabase / Brevo
    const validacion = await verificarCodigo2FA(
      email,
      pinIngresado,
      tipoOperacionPin ?? "login",
    );

    if (!validacion.valido) {
      setCargandoPin(false);
      setErrorPin(validacion.error ?? "Código incorrecto o expirado.");
      return;
    }

    if (tipoOperacionPin === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password: password,
      });

      setCargandoPin(false);

      if (error) {
        setErrorPin("No se pudo autorizar la sesión. Inténtalo nuevamente.");
      } else {
        setModalPinVisible(false);
      }
    } else if (tipoOperacionPin === "registro") {
      const rutFormateado = formatearRutFinal(limpiarRut(rut));
      const telefonoEstandarizado = estandarizarTelefonoChileno(telefono);

      // Enviamos comuna_id acorde al esquema normalizado
      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password: password,
        options: {
          data: {
            nombre: nombre.trim(),
            rut: rutFormateado,
            telefono: telefonoEstandarizado,
            comuna_id: 1, // Santiago Centro por defecto (clave foránea normalizada)
          },
        },
      });

      setCargandoPin(false);

      if (signUpError) {
        setModalPinVisible(false);
        setModalFeedback({
          visible: true,
          tipo: "error",
          titulo: "No se pudo crear la cuenta",
          mensaje:
            "No pudimos completar el registro. Revisa tus datos o intenta recuperar el acceso si ya tienes una cuenta.",
        });
      } else {
        setModalPinVisible(false);
      }
    }
  };

  const handleCancelarPin = () => {
    setModalPinVisible(false);
  };

  const handleRecuperarPassword = async () => {
    if (!emailRecuperar.trim()) {
      setModalFeedback({
        visible: true,
        tipo: "error",
        titulo: "Correo requerido",
        mensaje: "Ingresa tu correo para enviarte el enlace de recuperación.",
      });
      return;
    }

    setCargandoRecuperar(true);
    const { error } = await supabase.auth.resetPasswordForEmail(
      emailRecuperar.trim(),
    );
    setCargandoRecuperar(false);

    setModalRecuperarVisible(false);

    if (error) {
      setModalFeedback({
        visible: true,
        tipo: "error",
        titulo: "Error al enviar",
        mensaje: error.message,
      });
    } else {
      setModalFeedback({
        visible: true,
        tipo: "exito",
        titulo: "Enlace enviado",
        mensaje: "Revisa tu bandeja de entrada para restablecer tu contraseña.",
      });
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardContainer}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: tecladoVisible ? 240 : 40 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.header}>
              <View style={styles.logoBadge}>
                <Image
                  source={require("../../assets/logo.png")}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.title}>Mini-Trabajo</Text>
              <Text style={styles.subtitle}>
                {esRegistro
                  ? "Crea tu perfil laboral y empieza hoy"
                  : "Conecta con oportunidades y servicios"}
              </Text>
            </View>

            <View style={styles.segmentContainer}>
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  !esRegistro && styles.segmentBtnActive,
                ]}
                onPress={() => handleCambiarTab(false)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    !esRegistro && styles.segmentTextActive,
                  ]}
                >
                  Iniciar Sesión
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  esRegistro && styles.segmentBtnActive,
                ]}
                onPress={() => handleCambiarTab(true)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    esRegistro && styles.segmentTextActive,
                  ]}
                >
                  Registrarse
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formCard}>
              {esRegistro && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Nombre completo *</Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        campoEnfocado === "nombre" &&
                          styles.inputWrapperFocused,
                        errores.nombre ? styles.inputWrapperError : null,
                      ]}
                    >
                      <Ionicons
                        name="person-outline"
                        size={18}
                        color={
                          errores.nombre
                            ? "#ef4444"
                            : campoEnfocado === "nombre"
                              ? colors.accentBlue
                              : colors.textMuted
                        }
                        style={styles.inputIcon}
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="Ej: Fabián Molina"
                        placeholderTextColor={colors.textMuted}
                        value={nombre}
                        maxLength={80}
                        onChangeText={(t) => {
                          setErrores((p) => ({ ...p, nombre: undefined }));
                          setNombre(t);
                        }}
                        onFocus={() => setCampoEnfocado("nombre")}
                        onBlur={() => setCampoEnfocado(null)}
                      />
                    </View>
                    {errores.nombre && (
                      <Text style={styles.fieldErrorText}>
                        {errores.nombre}
                      </Text>
                    )}
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>RUT chileno *</Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        campoEnfocado === "rut" && styles.inputWrapperFocused,
                        errores.rut ? styles.inputWrapperError : null,
                      ]}
                    >
                      <Ionicons
                        name="card-outline"
                        size={18}
                        color={
                          errores.rut
                            ? "#ef4444"
                            : campoEnfocado === "rut"
                              ? colors.accentBlue
                              : colors.textMuted
                        }
                        style={styles.inputIcon}
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="19876543K"
                        placeholderTextColor={colors.textMuted}
                        value={rut}
                        onChangeText={handleRutChange}
                        onFocus={() => setCampoEnfocado("rut")}
                        onBlur={handleBlurRut}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={10}
                      />
                    </View>
                    {errores.rut && (
                      <Text style={styles.fieldErrorText}>{errores.rut}</Text>
                    )}
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>
                      Teléfono de contacto / WhatsApp *
                    </Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        campoEnfocado === "telefono" &&
                          styles.inputWrapperFocused,
                        errores.telefono ? styles.inputWrapperError : null,
                      ]}
                    >
                      <Ionicons
                        name="call-outline"
                        size={18}
                        color={
                          errores.telefono
                            ? "#ef4444"
                            : campoEnfocado === "telefono"
                              ? colors.accentBlue
                              : colors.textMuted
                        }
                        style={styles.inputIcon}
                      />
                      <View style={styles.phonePrefixBadge}>
                        <Text style={styles.phonePrefixText}>+56 9</Text>
                      </View>
                      <TextInput
                        style={styles.input}
                        placeholder="1234 5678"
                        placeholderTextColor={colors.textMuted}
                        value={telefono}
                        onChangeText={handleTelefonoChange}
                        onFocus={() => setCampoEnfocado("telefono")}
                        onBlur={() => setCampoEnfocado(null)}
                        keyboardType="number-pad"
                        maxLength={8}
                        autoCorrect={false}
                      />
                    </View>
                    {errores.telefono && (
                      <Text style={styles.fieldErrorText}>
                        {errores.telefono}
                      </Text>
                    )}
                  </View>
                </>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Correo electrónico *</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    campoEnfocado === "email" && styles.inputWrapperFocused,
                    errores.email ? styles.inputWrapperError : null,
                  ]}
                >
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={
                      errores.email
                        ? "#ef4444"
                        : campoEnfocado === "email"
                          ? colors.accentBlue
                          : colors.textMuted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="tu@correo.cl"
                    placeholderTextColor={colors.textMuted}
                    value={email}
                    onChangeText={(t) => {
                      setErrores((p) => ({ ...p, email: undefined }));
                      setEmail(t);
                    }}
                    onFocus={() => setCampoEnfocado("email")}
                    onBlur={() => setCampoEnfocado(null)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                </View>
                {errores.email && (
                  <Text style={styles.fieldErrorText}>{errores.email}</Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  {esRegistro ? "Contraseña segura *" : "Contraseña *"}
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    campoEnfocado === "password" && styles.inputWrapperFocused,
                    errores.password ? styles.inputWrapperError : null,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={
                      errores.password
                        ? "#ef4444"
                        : campoEnfocado === "password"
                          ? colors.accentBlue
                          : colors.textMuted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder={
                      esRegistro ? "Crea tu contraseña" : "Tu contraseña"
                    }
                    placeholderTextColor={colors.textMuted}
                    value={password}
                    onChangeText={handlePasswordChange}
                    onFocus={() => setCampoEnfocado("password")}
                    onBlur={() => setCampoEnfocado(null)}
                    secureTextEntry={!mostrarPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setMostrarPassword(!mostrarPassword)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={mostrarPassword ? "eye-outline" : "eye-off-outline"}
                      size={20}
                      color={colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                {errores.password && (
                  <Text style={styles.fieldErrorText}>{errores.password}</Text>
                )}

                {esRegistro && password.length > 0 && (
                  <View style={styles.reqContainer}>
                    <View style={styles.reqRow}>
                      <Ionicons
                        name={
                          estadoPassword.reglas.longitudMinima
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={14}
                        color={
                          estadoPassword.reglas.longitudMinima
                            ? "#22c55e"
                            : colors.textMuted
                        }
                      />
                      <Text
                        style={[
                          styles.reqText,
                          estadoPassword.reglas.longitudMinima &&
                            styles.reqTextOk,
                        ]}
                      >
                        Mínimo 8 caracteres
                      </Text>
                    </View>
                    <View style={styles.reqRow}>
                      <Ionicons
                        name={
                          estadoPassword.reglas.tieneMayuscula
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={14}
                        color={
                          estadoPassword.reglas.tieneMayuscula
                            ? "#22c55e"
                            : colors.textMuted
                        }
                      />
                      <Text
                        style={[
                          styles.reqText,
                          estadoPassword.reglas.tieneMayuscula &&
                            styles.reqTextOk,
                        ]}
                      >
                        Al menos una mayúscula (A-Z)
                      </Text>
                    </View>
                    <View style={styles.reqRow}>
                      <Ionicons
                        name={
                          estadoPassword.reglas.tieneMinuscula
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={14}
                        color={
                          estadoPassword.reglas.tieneMinuscula
                            ? "#22c55e"
                            : colors.textMuted
                        }
                      />
                      <Text
                        style={[
                          styles.reqText,
                          estadoPassword.reglas.tieneMinuscula &&
                            styles.reqTextOk,
                        ]}
                      >
                        Al menos una minúscula (a-z)
                      </Text>
                    </View>
                    <View style={styles.reqRow}>
                      <Ionicons
                        name={
                          estadoPassword.reglas.tieneNumero
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={14}
                        color={
                          estadoPassword.reglas.tieneNumero
                            ? "#22c55e"
                            : colors.textMuted
                        }
                      />
                      <Text
                        style={[
                          styles.reqText,
                          estadoPassword.reglas.tieneNumero && styles.reqTextOk,
                        ]}
                      >
                        Al menos un número (0-9)
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.btnSubmit}
                onPress={esRegistro ? handleRegistro : handleLogin}
                disabled={cargando}
                activeOpacity={0.85}
              >
                {cargando ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <View style={styles.btnContent}>
                    <Text style={styles.btnSubmitText}>
                      {esRegistro ? "Crear mi cuenta" : "Iniciar Sesión"}
                    </Text>
                    <Ionicons
                      name={esRegistro ? "arrow-forward" : "log-in-outline"}
                      size={18}
                      color="#ffffff"
                    />
                  </View>
                )}
              </TouchableOpacity>

              {!esRegistro && (
                <TouchableOpacity
                  style={styles.forgotBtnCenter}
                  onPress={() => setModalRecuperarVisible(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.forgotBtnText}>
                    ¿Olvidaste tu contraseña?
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>

      {/* MODAL 2FA: PIN de seguridad */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalPinVisible}
        onRequestClose={handleCancelarPin}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View style={styles.feedbackCard}>
            <View
              style={[
                styles.feedbackIconWrap,
                { backgroundColor: colors.accentBlueBg },
              ]}
            >
              <Ionicons
                name="key-outline"
                size={32}
                color={colors.accentBlue}
              />
            </View>

            <Text style={styles.feedbackTitle}>Verificación en 2 Pasos</Text>
            <Text style={styles.feedbackMsg}>
              {`Enviamos un código de seguridad de 6 dígitos a:\n`}
              <Text style={{ fontWeight: "700", color: colors.accentBlue }}>
                {email.trim().toLowerCase()}
              </Text>
              {`\nIngrésalo a continuación para verificar tu identidad:`}
            </Text>

            <TextInput
              style={styles.pinInput}
              placeholder="000000"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={pinIngresado}
              onChangeText={(t) => {
                setErrorPin(null);
                setPinIngresado(t.replace(/[^0-9]/g, ""));
              }}
              textAlign="center"
              autoFocus={true}
            />

            {errorPin && (
              <Text style={[styles.fieldErrorText, { marginBottom: 8 }]}>
                {errorPin}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleReenviarCodigo}
              disabled={segundosReenvio > 0 || reenviandoCodigo}
              activeOpacity={0.7}
              style={{ marginBottom: 12, paddingVertical: 4 }}
            >
              <Text
                style={{
                  color:
                    segundosReenvio > 0
                      ? colors.textMuted
                      : colors.accentBlue,
                  fontSize: 13,
                  fontWeight: "600",
                  textAlign: "center",
                }}
              >
                {reenviandoCodigo
                  ? "Enviando nuevo código…"
                  : segundosReenvio > 0
                    ? `Reenviar código en ${segundosReenvio}s`
                    : "¿No recibiste el correo? Reenviar código"}
              </Text>
            </TouchableOpacity>

            <View
              style={{
                flexDirection: "row",
                gap: 10,
                width: "100%",
                marginTop: 8,
              }}
            >
              <TouchableOpacity
                style={[styles.btnModalOkError, { flex: 1 }]}
                onPress={handleCancelarPin}
              >
                <Text
                  style={{ color: colors.textSecondary, fontWeight: "600" }}
                >
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnModalOkExito, { flex: 2 }]}
                onPress={handleConfirmarPin}
                disabled={cargandoPin}
              >
                {cargandoPin ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.btnModalOkText}>Verificar y Entrar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL RECUPERAR CONTRASEÑA */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalRecuperarVisible}
        onRequestClose={() => setModalRecuperarVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View style={styles.feedbackCard}>
            <View
              style={[
                styles.feedbackIconWrap,
                { backgroundColor: colors.accentBlueBg },
              ]}
            >
              <Ionicons
                name="mail-unread-outline"
                size={32}
                color={colors.accentBlue}
              />
            </View>

            <Text style={styles.feedbackTitle}>Recuperar Contraseña</Text>
            <Text style={styles.feedbackMsg}>
              Ingresa tu correo registrado para enviarte las instrucciones de
              restablecimiento.
            </Text>

            <View style={styles.recuperarInputWrapper}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={colors.textMuted}
                style={{ marginRight: 8 }}
              />
              <TextInput
                style={styles.recuperarInput}
                placeholder="tu@correo.cl"
                placeholderTextColor={colors.textMuted}
                value={emailRecuperar}
                onChangeText={setEmailRecuperar}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View
              style={{
                flexDirection: "row",
                gap: 10,
                width: "100%",
                marginTop: 8,
              }}
            >
              <TouchableOpacity
                style={[styles.btnModalOkError, { flex: 1 }]}
                onPress={() => setModalRecuperarVisible(false)}
              >
                <Text
                  style={{ color: colors.textSecondary, fontWeight: "600" }}
                >
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnModalOkExito, { flex: 2 }]}
                onPress={handleRecuperarPassword}
                disabled={cargandoRecuperar}
              >
                {cargandoRecuperar ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.btnModalOkText}>Enviar enlace</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL FEEDBACK GENERAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalFeedback.visible}
        onRequestClose={() =>
          setModalFeedback((prev) => ({ ...prev, visible: false }))
        }
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View style={styles.feedbackCard}>
            <View
              style={[
                styles.feedbackIconWrap,
                modalFeedback.tipo === "error"
                  ? styles.feedbackIconError
                  : styles.feedbackIconExito,
              ]}
            >
              <Ionicons
                name={
                  modalFeedback.tipo === "error"
                    ? "alert-circle"
                    : "checkmark-circle"
                }
                size={34}
                color={modalFeedback.tipo === "error" ? "#ef4444" : "#22c55e"}
              />
            </View>

            <Text style={styles.feedbackTitle}>{modalFeedback.titulo}</Text>
            <Text style={styles.feedbackMsg}>{modalFeedback.mensaje}</Text>

            <TouchableOpacity
              style={[
                styles.btnModalOk,
                modalFeedback.tipo === "error"
                  ? styles.btnModalOkError
                  : styles.btnModalOkExito,
              ]}
              activeOpacity={0.85}
              onPress={() =>
                setModalFeedback((prev) => ({ ...prev, visible: false }))
              }
            >
              <Text
                style={[
                  styles.btnModalOkText,
                  modalFeedback.tipo === "error" && {
                    color: colors.textPrimary,
                  },
                ]}
              >
                Entendido
              </Text>
            </TouchableOpacity>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
