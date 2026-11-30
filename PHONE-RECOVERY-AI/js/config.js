/* ==========================================================================
   PHONE RECOVERY AI — config.js
   Conexión a la base de datos (Supabase / PostgreSQL).

   La clave "publishable" es pública por diseño: solo permite lo que
   autorizan las políticas RLS de las tablas pra_* (datos ficticios de demo).
   Para trabajar sin base de datos (solo localStorage), deja supabaseUrl vacío.
   ========================================================================== */
window.PRA_CONFIG = {
  supabaseUrl: "https://ravpqgkcoomqjkoeoxjq.supabase.co",
  supabaseKey: "sb_publishable_O7HV0MPzArgR_GCTIbaRvw_1VjHB10L"
};
