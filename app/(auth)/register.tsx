import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  Alert, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { Link, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/constants/theme';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleRegister = async () => {
    if (!name || !email || !password) {
      Alert.alert('Error', 'Rellena todos los campos');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'La contraseña debe tener al menos 6 caracteres');
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) {
      Alert.alert('Error al registrarse', error.message);
      setLoading(false);
      return;
    }
    if (data.user) {
      await supabase.from('profiles').upsert({ id: data.user.id, name }, { onConflict: 'id' });
    }
    setLoading(false);
    Alert.alert('¡Cuenta creada!', 'Ya puedes iniciar sesión.', [
      { text: 'OK', onPress: () => router.replace('/(auth)/login') },
    ]);
  };

  const InputField = ({
    label, icon, value, onChangeText, placeholder, secureTextEntry, keyboardType, autoCapitalize,
  }: any) => (
    <View>
      <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: colors.textSecondary, marginBottom: 8 }}>
        {label}
      </Text>
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingHorizontal: 14,
      }}>
        <Ionicons name={icon} size={18} color={colors.textTertiary} />
        <TextInput
          style={{
            flex: 1,
            paddingVertical: 14,
            paddingHorizontal: 10,
            fontSize: 15,
            fontFamily: fonts.regular,
            color: colors.textPrimary,
          }}
          placeholder={placeholder}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          placeholderTextColor={colors.textTertiary}
        />
        {label === 'Contraseña' && (
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Branding */}
        <View style={{ alignItems: 'center', marginBottom: 48 }}>
          <View style={{
            width: 72, height: 72, borderRadius: 20,
            backgroundColor: colors.primaryLight,
            alignItems: 'center', justifyContent: 'center', marginBottom: 16,
          }}>
            <Text style={{ fontSize: 36 }}>💰</Text>
          </View>
          <Text style={{ fontSize: 28, fontFamily: fonts.bold, color: colors.textPrimary }}>
            Crear cuenta
          </Text>
          <Text style={{ fontSize: 15, fontFamily: fonts.regular, color: colors.textSecondary, marginTop: 4 }}>
            Empieza a controlar tus finanzas
          </Text>
        </View>

        {/* Form */}
        <View style={{ gap: 16 }}>
          <InputField
            label="Nombre"
            icon="person-outline"
            value={name}
            onChangeText={setName}
            placeholder="Tu nombre"
          />
          <InputField
            label="Email"
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            placeholder="tu@email.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <InputField
            label="Contraseña"
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            placeholder="Mínimo 6 caracteres"
            secureTextEntry={!showPassword}
          />

          <TouchableOpacity
            style={{
              backgroundColor: colors.primary,
              borderRadius: 12,
              paddingVertical: 16,
              alignItems: 'center',
              marginTop: 8,
              opacity: loading ? 0.6 : 1,
              shadowColor: colors.primary,
              shadowOpacity: 0.4,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
              elevation: 8,
            }}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Text style={{ fontSize: 16, fontFamily: fonts.semibold, color: '#FFFFFF' }}>
              {loading ? 'Creando cuenta...' : 'Crear cuenta'}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 16 }}>
            <Text style={{ fontSize: 14, fontFamily: fonts.regular, color: colors.textSecondary }}>
              ¿Ya tienes cuenta?{' '}
            </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity>
                <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.primary }}>
                  Iniciar sesión
                </Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
