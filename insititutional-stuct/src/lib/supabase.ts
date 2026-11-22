import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://yfqklviecoirahttyhul.supabase.co';
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_uv7Xyud3E-01uqlfjnRqTw_IlAYB71-';

export const supabase = createClient(supabaseUrl, supabasePublishableKey);
