/** Spanish text for the known errors the auth endpoints return. */
const MESSAGES: Record<string, string> = {
  CredentialsSignin:
    "Datos incorrectos o demasiados intentos. Prueba de nuevo en un momento.",
  "Invalid credentials or too many attempts. Try again shortly.":
    "Datos incorrectos o demasiados intentos. Prueba de nuevo en un momento.",
  BCRYPT_BUSY: "El servidor está ocupado. Prueba de nuevo en un momento.",
  "Server busy, please try again shortly":
    "El servidor está ocupado. Prueba de nuevo en un momento.",
  "Too many requests": "Demasiadas solicitudes. Espera un momento.",
  "Captcha verification required. Please try again.":
    "Completa la verificación de seguridad.",
  "Captcha verification required": "Completa la verificación de seguridad.",
  "Captcha verification failed. Please try again.":
    "Falló la verificación de seguridad. Prueba de nuevo.",
  "Registration is disabled": "El registro está cerrado.",
  "Alias, name, and password are required":
    "Completa el alias, el nombre y la contraseña.",
  "Alias must be 3-32 characters: letters, numbers, underscore, dot, or dash":
    "El alias debe tener de 3 a 32 caracteres: letras, números, guion, guion bajo o punto.",
  "Name must be 48 characters or less": "El nombre admite hasta 48 caracteres.",
  "Password must be between 6 and 128 characters":
    "La contraseña debe tener entre 6 y 128 caracteres.",
  "Password must not contain spaces":
    "La contraseña no puede contener espacios.",
  "Participation mode is required": "Elige una modalidad de participación.",
  "Participation mode must be IN_PERSON or VIRTUAL":
    "La modalidad de participación debe ser presencial o virtual.",
  "Alias is already taken": "Ese alias ya está en uso.",
  "Internal server error": "Ocurrió un error en el servidor.",
};

export function authMessage(error: string): string {
  return MESSAGES[error] ?? error;
}
