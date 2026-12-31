import { createClient } from '@supabase/supabase-js';
import { prepararEnvioDeFoto } from '@/app/admin/_actions/images';

/**
 * Envia uma foto de produto para o bucket `products` e devolve o caminho que
 * vai em `product_images.storage_path`.
 *
 * O cookie da sessão é `httpOnly`, então o navegador não tem como se
 * identificar no Storage. O servidor confere que é a administradora e devolve
 * um endereço assinado, que vale para UM arquivo e por pouco tempo; a foto sobe
 * direto, sem passar pelo nosso servidor.
 */
export async function uploadProductImage(file: File, productId: string): Promise<string> {
  const r = await prepararEnvioDeFoto({ productId, tipo: file.type });
  if (!r.ok) throw new Error(r.error);

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: 'uni-envio' },
  });
  const { error } = await supabase.storage
    .from('products')
    .uploadToSignedUrl(r.data.path, r.data.token, file, { contentType: file.type, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return r.data.path;
}
