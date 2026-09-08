import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

// ---------- Products ----------
/** Fetch all active products */
const fetchProducts = async (): Promise<Tables<'products'>[]> => {
  const { data, error } = await supabase.from('products').select('*').eq('is_active', true);
  if (error) throw error;
  return data as Tables<'products'>[];
};

/** Hook to get products list */
export const useProducts = () => {
  return useQuery<Tables<'products'>[]>({
    queryKey: ['products'],
    queryFn: fetchProducts,
    staleTime: 5 * 60 * 1000,
  });
};

/** Hook to create a product */
export const useCreateProduct = () => {
  const queryClient = useQueryClient();
  return useMutation(
    async (newProduct: TablesInsert<'products'>) => {
      const { data, error } = await supabase.from('products').insert(newProduct).select().single();
      if (error) throw error;
      return data as Tables<'products'>;
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['products'] });
      },
    }
  );
};

/** Hook to update a product */
export const useUpdateProduct = () => {
  const queryClient = useQueryClient();
  return useMutation(
    async ({ id, updates }: { id: string; updates: TablesUpdate<'products'> }) => {
      const { data, error } = await supabase.from('products').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data as Tables<'products'>;
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['products'] });
      },
    }
  );
};

/** Hook to delete a product */
export const useDeleteProduct = () => {
  const queryClient = useQueryClient();
  return useMutation(
    async (id: string) => {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      return id;
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['products'] });
      },
    }
  );
};

// ---------- Orders ----------
/** Fetch orders based on selected country and user role */
export const fetchOrders = async (selectedPaysId: string, user: any, isSelfOrderer: boolean) => {
  let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
  if (isSelfOrderer && user) query = query.eq('created_by', user.id);
  const { data, error } = await query;
  if (error) throw error;
  return data as any;
};

/** Hook to get orders list */
export const useOrders = (selectedPaysId: string, user: any, isSelfOrderer: boolean) => {
  return useQuery({
    queryKey: ['orders', selectedPaysId, user?.id, isSelfOrderer],
    queryFn: () => fetchOrders(selectedPaysId, user, isSelfOrderer),
    enabled: !!user,
    staleTime: 0,
  });
};

/** Hook to create a new order (simplified) */
export const useCreateOrder = () => {
  const queryClient = useQueryClient();
  return useMutation(
    async (payload: any) => {
      const { orderData, items } = payload;
      const { data: order, error } = await supabase.from('orders').insert(orderData).select().single();
      if (error) throw error;
      const { error: itemsError } = await supabase.from('order_items').insert(items.map((i: any) => ({ ...i, order_id: order.id })));
      if (itemsError) throw itemsError;
      return order;
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['orders'] });
      },
    }
  );
};
