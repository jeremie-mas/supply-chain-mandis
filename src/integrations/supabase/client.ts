// Les pages importent encore `supabase` depuis ce fichier : c'est désormais le client du backend
// Django (src/lib/backend.ts), avec la même interface. Les imports seront renommés au bloc 6,
// quand Supabase sera retiré du dépôt.
export { backend as supabase } from '@/lib/backend';
