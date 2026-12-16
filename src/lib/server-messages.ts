/**
 * Spanish text for the errors the API returns. The server keeps its own
 * messages; only what reaches the screen is translated.
 */
const MESSAGES: Record<string, string> = {
  // Session and access
  Forbidden: "No tienes permiso para hacer esto.",
  Unauthorized: "Inicia sesión de nuevo.",
  "Invalid request origin": "El origen de la solicitud no es válido.",
  "Too many requests": "Demasiadas solicitudes. Espera un momento.",
  "Internal server error": "Ocurrió un error en el servidor.",
  "Server busy, please try again shortly":
    "El servidor está ocupado. Prueba de nuevo en un momento.",
  "Please try again": "Prueba de nuevo.",
  // Event
  "The CTF hasn't started yet": "El CTF todavía no empezó.",
  "The CTF has ended": "El CTF terminó.",
  "The CTF is paused": "El CTF está en pausa.",
  "startTime is required": "La hora de inicio es obligatoria.",
  "startTime/endTime must be valid dates": "Las fechas no son válidas.",
  "endTime must be after startTime": "El fin debe ser posterior al inicio.",
  "leaderboardFreezeMinutes must be a non-negative integer":
    "El congelamiento debe ser un número entero, cero o más.",
  "leaderboardFreezeMinutes cannot exceed total competition duration":
    "El congelamiento no puede durar más que la competencia.",
  "Choose pause (1–1440 minutes), resume, or adjust (+5/−5 minutes)":
    "Elige pausar (1 a 1440 minutos), reanudar o ajustar (+5/−5 minutos).",
  "Start the instance pause controller before enabling suspension":
    "Enciende el controlador de pausa antes de activar la suspensión.",
  "The event must be active. Adjustments require an ongoing pause and must leave time remaining; use Resume event to end it.":
    "El evento debe estar activo. Solo se ajusta una pausa en curso y debe quedar tiempo; para terminarla, usa «Reanudar evento».",
  // Challenges, flags and hints
  "Challenge not found": "El reto no existe.",
  "dynamicFlags must be a boolean": "La flag por equipo debe ser sí o no.",
  "dynamicFlags cannot be used with multipleFlags":
    "La flag por equipo no se puede usar con varias flags.",
  "dynamicFlags is only available on dynamic challenges":
    "La flag por equipo solo existe en retos con contenedor.",
  "dynamicFlags requires the flag to be content: letters, digits, - and _":
    "Con flag por equipo, la flag solo admite letras, números, - y _.",
  "flagContent must be letters, digits, - and _":
    "El contenido de la flag solo admite letras, números, - y _.",
  "flagContent must be letters, digits, - and _ (or null to clear)":
    "El contenido de la flag solo admite letras, números, - y _.",
  "flagPrefix may only contain letters, digits, '-' and '_'":
    "El prefijo solo admite letras, números, - y _.",
  "No team flag has been issued for this challenge yet":
    "Todavía no tienes una flag para este reto. Si tiene instancia, iníciala; si no, avisa a un organizador.",
  "Challenge is locked": "El reto está bloqueado.",
  "challengeId and flag are required": "Faltan el reto o la flag.",
  "challengeId is required": "Falta el reto.",
  "Hint not found": "La pista no existe.",
  "hintId is required": "Falta la pista.",
  "Not enough points to purchase this hint":
    "No tienes puntos suficientes para esta pista.",
  "You must be in a team to submit flags":
    "Necesitas un equipo para enviar flags.",
  "You must be in a team to purchase hints":
    "Necesitas un equipo para comprar pistas.",
  "points must be a non-negative integer":
    "Los puntos deben ser un número entero, cero o más.",
  "link must be an http(s) URL": "El enlace debe ser http o https.",
  "flag points and hint costs must be non-negative integers":
    "Los puntos y costos deben ser números enteros, cero o más.",
  "title, description, points, category, and difficulty are required":
    "Completa título, descripción, puntos, categoría y dificultad.",
  "A purchased hint cannot be removed or change its cost":
    "Una pista comprada no se puede quitar ni cambiar de costo.",
  "A hint no longer exists. Reload and try again":
    "Una pista ya no existe. Recarga y prueba de nuevo.",
  "hints must be a list of { id?, content, cost }":
    "Las pistas no tienen un formato válido.",
  "hints must be an array of { content, cost }":
    "Las pistas no tienen un formato válido.",
  "hints must be valid JSON": "Las pistas no tienen un formato válido.",
  // Files
  "File not found": "El archivo no existe.",
  "file is required": "Falta el archivo.",
  "File is too large (max 25 MB)": "El archivo supera los 25 MB.",
  "Total file size exceeds the 100 MB limit":
    "Los archivos del reto superan los 100 MB en total.",
  "multipart form required": "El formulario no es válido.",
  // Instances and images
  "instance not found": "La instancia no existe.",
  "instance already running": "La instancia ya está encendida.",
  "image not built": "La imagen todavía no está construida.",
  "not a dynamic challenge": "Este reto no usa contenedor.",
  "Challenge has no container config": "Este reto no usa contenedor.",
  "Instance suspension/resume is pending":
    "La instancia se está suspendiendo o reanudando.",
  "Your team has no instance yet — join a team":
    "Necesitas un equipo para usar instancias.",
  "Could not remove container; state preserved for retry":
    "No se pudo eliminar el contenedor. Prueba de nuevo.",
  "ttlMinutes must be a positive integer or null":
    "La duración debe ser un número entero de minutos mayor que cero.",
  "Dockerfile is empty": "El Dockerfile está vacío.",
  "Dockerfile exceeds 64 KB": "El Dockerfile supera los 64 KB.",
  "Dockerfile must contain a FROM instruction":
    "El Dockerfile necesita una instrucción FROM.",
  "Dockerfile must declare exactly one EXPOSE port":
    "El Dockerfile debe declarar un solo puerto con EXPOSE.",
  "purpose must be ATTACHMENT or BUILD": "El tipo de archivo no es válido.",
  "visibility must be ATTACHMENT or BUILD": "El tipo de archivo no es válido.",
  "File is not available": "El archivo no está disponible.",
  "Not available in an individual event":
    "No está disponible en un evento individual.",
  "EXPOSE port must be numeric": "El puerto de EXPOSE debe ser un número.",
  "EXPOSE port must be between 1 and 65535":
    "El puerto de EXPOSE debe estar entre 1 y 65535.",
  "EXPOSE port must be TCP": "El puerto de EXPOSE debe ser TCP.",
  // Teams
  "Team not found": "El equipo no existe.",
  "You are not in a team": "No estás en un equipo.",
  "You are already in a team": "Ya estás en un equipo.",
  "Only the team leader can customize the team":
    "Solo el líder puede personalizar el equipo.",
  "Team name is required (max 32 chars)":
    "Escribe un nombre de equipo de hasta 32 caracteres.",
  "Team name is already taken": "Ese nombre de equipo ya está en uso.",
  "Team code is required": "Escribe el código del equipo.",
  "Team code is already taken": "Ese código de equipo ya está en uso.",
  "Team name or code is already taken":
    "Ese nombre o código de equipo ya está en uso.",
  "Invalid team code": "El código del equipo no es válido.",
  "Too many failed attempts. Try again later.":
    "Demasiados intentos fallidos. Prueba más tarde.",
  "name must be a string of max 32 characters":
    "El nombre debe tener hasta 32 caracteres.",
  "code must be a string of 1-12 characters":
    "El código debe tener entre 1 y 12 caracteres.",
  "icon must be an icon name like GiRaven": "Elige un logo de la lista.",
  "color must be a hex color like #ff00aa":
    "El color debe ser un código como #ff00aa.",
  // Users and passwords
  "User not found": "El usuario no existe.",
  "Alias already exists": "Ese alias ya está en uso.",
  "Alias is already taken": "Ese alias ya está en uso.",
  "alias, name, and password are required":
    "Completa el alias, el nombre y la contraseña.",
  "Alias, name, and password are required":
    "Completa el alias, el nombre y la contraseña.",
  "Alias must be 3-32 characters: letters, numbers, underscore, dot, or dash":
    "El alias debe tener de 3 a 32 caracteres: letras, números, guion, guion bajo o punto.",
  "name must not be empty": "El nombre no puede estar vacío.",
  "name must be max 48 characters": "El nombre admite hasta 48 caracteres.",
  "User must be in a team to be a leader":
    "Para ser líder, el usuario debe estar en un equipo.",
  "Team already has a leader": "El equipo ya tiene un líder.",
  "Cannot delete your own account": "No puedes eliminar tu propia cuenta.",
  "Current password is incorrect": "La contraseña actual no es correcta.",
  "Password must not contain spaces":
    "La contraseña no puede contener espacios.",
  // Announcements, rules, import and backup
  "Announcement not found": "El anuncio no existe.",
  "title and content are required": "Completa el título y el contenido.",
  "Invalid format - rules must be a string": "Las reglas no son válidas.",
  "No data provided for import": "El archivo no tiene datos para importar.",
  "Invalid import payload": "El contenido del archivo no es válido.",
  "Invalid reference in import payload":
    "El archivo contiene una referencia que no existe.",
  "users are not part of the content-only export":
    "La importación no admite usuarios.",
  "Invalid zip file": "El archivo ZIP no es válido.",
  "Zip must contain a dump.sql": "Al ZIP le falta dump.sql.",
  "Zip contains unsafe entry names": "El ZIP contiene rutas no permitidas.",
  "Restore failed": "No se pudo restaurar el respaldo.",
};

const PATTERNS: [RegExp, (...values: string[]) => string][] = [
  [
    /^Rate limited\. Wait (\d+)s before submitting again\.$/,
    (seconds) => `Espera ${seconds} s antes de enviar otra flag.`,
  ],
  [
    /^Team is full \(max (\d+) members\)$/,
    (max) => `El equipo está completo (máximo ${max}).`,
  ],
  [
    /^(?:Name must be|name must be max) (\d+) characters(?: or less)?$/,
    (max) => `El nombre admite hasta ${max} caracteres.`,
  ],
  [
    /^Password must be between (\d+) and (\d+) characters$/,
    (min, max) => `La contraseña debe tener entre ${min} y ${max} caracteres.`,
  ],
  [
    /^(Title|Content) cannot exceed (\d+) characters$/,
    (field, max) =>
      `El ${field === "Title" ? "título" : "contenido"} admite hasta ${max} caracteres.`,
  ],
  [
    /^Too many files \(max (\d+) per challenge\)$/,
    (max) => `Demasiados archivos (máximo ${max} por reto).`,
  ],
  [
    /^Dockerfile copies "(.+)", which is not in the build context$/,
    (source) =>
      `El Dockerfile copia «${source}», que no está entre los archivos de la imagen.`,
  ],
  [
    /^build context file "(.+)" is not copied by the Dockerfile$/,
    (name) => `El Dockerfile no copia el archivo de la imagen «${name}».`,
  ],
  [
    /^orchestrator unreachable: ([\s\S]*)$/,
    (detail) => `No se pudo conectar con el orquestador: ${detail}`,
  ],
];

function translate(error: string): string | null {
  if (Object.hasOwn(MESSAGES, error)) return MESSAGES[error];
  for (const [pattern, text] of PATTERNS) {
    const match = error.match(pattern);
    if (match) return text(...match.slice(1));
  }
  return null;
}

/** Unknown messages are kept as they are: better in English than hidden. */
export function serverMessage(
  error: unknown,
  fallback = "Ocurrió un error. Prueba de nuevo.",
): string {
  if (typeof error !== "string" || !error) return fallback;
  const whole = translate(error);
  if (whole) return whole;
  // The Dockerfile check joins several problems into one message.
  return error
    .split("; ")
    .map((part) => translate(part) ?? part)
    .join(" ");
}
