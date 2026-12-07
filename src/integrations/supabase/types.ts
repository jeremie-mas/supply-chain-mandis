export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_label: string | null
          id: string
          module: string
          pays_id: string | null
          user_id: string | null
          user_name: string | null
          user_role: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_label?: string | null
          id?: string
          module: string
          pays_id?: string | null
          user_id?: string | null
          user_name?: string | null
          user_role?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_label?: string | null
          id?: string
          module?: string
          pays_id?: string | null
          user_id?: string | null
          user_name?: string | null
          user_role?: string | null
        }
        Relationships: []
      }
      client_product_access: {
        Row: {
          created_at: string
          id: string
          is_allowed: boolean
          monthly_quota: number | null
          product_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_allowed?: boolean
          monthly_quota?: number | null
          product_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_allowed?: boolean
          monthly_quota?: number | null
          product_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      commercial_zones: {
        Row: {
          canton: string | null
          commune: string | null
          created_at: string
          created_by: string | null
          id: string
          pays_id: string
          prefecture: string | null
          region: string
          scope_level: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canton?: string | null
          commune?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          pays_id?: string
          prefecture?: string | null
          region: string
          scope_level: string
          user_id: string
        }
        Update: {
          canton?: string | null
          commune?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          pays_id?: string
          prefecture?: string | null
          region?: string
          scope_level?: string
          user_id?: string
        }
        Relationships: []
      }
      decoder_role_prices: {
        Row: {
          prix_carton: number
          prix_unite: number
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          prix_carton: number
          prix_unite: number
          role: string
          updated_at?: string
        }
        Update: {
          prix_carton?: number
          prix_unite?: number
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      decoders: {
        Row: {
          assigned_at: string | null
          assigned_order_id: string | null
          carton_no: string
          created_at: string
          id: string
          pays_id: string
          product_id: string | null
          serial_number: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_order_id?: string | null
          carton_no: string
          created_at?: string
          id?: string
          pays_id: string
          product_id?: string | null
          serial_number: string
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_at?: string | null
          assigned_order_id?: string | null
          carton_no?: string
          created_at?: string
          id?: string
          pays_id?: string
          product_id?: string | null
          serial_number?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "decoders_assigned_order_id_fkey"
            columns: ["assigned_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decoders_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decoders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          created_at: string
          file_path: string
          file_size: number
          id: string
          mime_type: string | null
          name: string
          pays_id: string | null
          updated_at: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          file_path: string
          file_size?: number
          id?: string
          mime_type?: string | null
          name: string
          pays_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          file_path?: string
          file_size?: number
          id?: string
          mime_type?: string | null
          name?: string
          pays_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: []
      }
      localities: {
        Row: {
          canton: string
          cat_type: string | null
          commune: string | null
          created_at: string
          id: string
          localite: string
          pays_id: string
          prefecture: string
          region: string
          type: string | null
        }
        ComputedFields: never
        Insert: {
          canton: string
          cat_type?: string | null
          commune?: string | null
          created_at?: string
          id?: string
          localite: string
          pays_id?: string
          prefecture: string
          region: string
          type?: string | null
        }
        Update: {
          canton?: string
          cat_type?: string | null
          commune?: string | null
          created_at?: string
          id?: string
          localite?: string
          pays_id?: string
          prefecture?: string
          region?: string
          type?: string | null
        }
        Relationships: []
      }
      module_access: {
        Row: {
          created_at: string
          id: string
          is_enabled: boolean
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          unit_price: number
          voucher_formule: Database["public"]["Enums"]["voucher_formule"] | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          unit_price: number
          voucher_formule?:
            | Database["public"]["Enums"]["voucher_formule"]
            | null
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          unit_price?: number
          voucher_formule?:
            | Database["public"]["Enums"]["voucher_formule"]
            | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          client: string
          client_type: string
          created_at: string
          created_by: string | null
          created_by_role: string | null
          delivery_confirmation_note: string | null
          delivery_confirmation_status: string | null
          delivery_confirmed_at: string | null
          delivery_date: string | null
          delivery_photo_url: string | null
          id: string
          locality_canton: string | null
          locality_commune: string | null
          locality_name: string | null
          locality_prefecture: string | null
          locality_region: string | null
          notes: string | null
          order_number: string
          payment_method: string | null
          payment_operator: string | null
          payment_phone: string | null
          payment_reference: string | null
          payment_status: string
          payment_submitted_at: string | null
          payment_validated_at: string | null
          payment_validated_by: string | null
          pays_id: string
          shipment_transporter: string | null
          shipped_at: string | null
          shipped_by: string | null
          status: string
          total: number
          updated_at: string
          validation_do_at: string | null
          validation_do_by: string | null
          validation_do_by_name: string | null
          validation_ventes_at: string | null
          validation_ventes_by: string | null
          validation_ventes_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          client: string
          client_type: string
          created_at?: string
          created_by?: string | null
          created_by_role?: string | null
          delivery_confirmation_note?: string | null
          delivery_confirmation_status?: string | null
          delivery_confirmed_at?: string | null
          delivery_date?: string | null
          delivery_photo_url?: string | null
          id?: string
          locality_canton?: string | null
          locality_commune?: string | null
          locality_name?: string | null
          locality_prefecture?: string | null
          locality_region?: string | null
          notes?: string | null
          order_number: string
          payment_method?: string | null
          payment_operator?: string | null
          payment_phone?: string | null
          payment_reference?: string | null
          payment_status?: string
          payment_submitted_at?: string | null
          payment_validated_at?: string | null
          payment_validated_by?: string | null
          pays_id: string
          shipment_transporter?: string | null
          shipped_at?: string | null
          shipped_by?: string | null
          status?: string
          total?: number
          updated_at?: string
          validation_do_at?: string | null
          validation_do_by?: string | null
          validation_do_by_name?: string | null
          validation_ventes_at?: string | null
          validation_ventes_by?: string | null
          validation_ventes_by_name?: string | null
        }
        Update: {
          client?: string
          client_type?: string
          created_at?: string
          created_by?: string | null
          created_by_role?: string | null
          delivery_confirmation_note?: string | null
          delivery_confirmation_status?: string | null
          delivery_confirmed_at?: string | null
          delivery_date?: string | null
          delivery_photo_url?: string | null
          id?: string
          locality_canton?: string | null
          locality_commune?: string | null
          locality_name?: string | null
          locality_prefecture?: string | null
          locality_region?: string | null
          notes?: string | null
          order_number?: string
          payment_method?: string | null
          payment_operator?: string | null
          payment_phone?: string | null
          payment_reference?: string | null
          payment_status?: string
          payment_submitted_at?: string | null
          payment_validated_at?: string | null
          payment_validated_by?: string | null
          pays_id?: string
          shipment_transporter?: string | null
          shipped_at?: string | null
          shipped_by?: string | null
          status?: string
          total?: number
          updated_at?: string
          validation_do_at?: string | null
          validation_do_by?: string | null
          validation_do_by_name?: string | null
          validation_ventes_at?: string | null
          validation_ventes_by?: string | null
          validation_ventes_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
        ]
      }
      pays: {
        Row: {
          code: string
          devise: string
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          code: string
          devise?: string
          id: string
          nom: string
        }
        Update: {
          code?: string
          devise?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          category: string
          colisage: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          pays_id: string | null
          prix_achat: number
          prix_vente: number
          reference: string
          sous_type: string | null
          unite: string
          updated_at: string
          voucher_formule: Database["public"]["Enums"]["voucher_formule"] | null
        }
        ComputedFields: never
        Insert: {
          category: string
          colisage?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          pays_id?: string | null
          prix_achat?: number
          prix_vente?: number
          reference: string
          sous_type?: string | null
          unite?: string
          updated_at?: string
          voucher_formule?:
            | Database["public"]["Enums"]["voucher_formule"]
            | null
        }
        Update: {
          category?: string
          colisage?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          pays_id?: string | null
          prix_achat?: number
          prix_vente?: number
          reference?: string
          sous_type?: string | null
          unite?: string
          updated_at?: string
          voucher_formule?:
            | Database["public"]["Enums"]["voucher_formule"]
            | null
        }
        Relationships: [
          {
            foreignKeyName: "products_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          localite: string | null
          pays_id: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          localite?: string | null
          pays_id?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          localite?: string | null
          pays_id?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
        ]
      }
      stock: {
        Row: {
          entrepot: string
          id: string
          pays_id: string
          product_id: string
          quantite: number
          seuil_min: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          entrepot?: string
          id?: string
          pays_id: string
          product_id: string
          quantite?: number
          seuil_min?: number
          updated_at?: string
        }
        Update: {
          entrepot?: string
          id?: string
          pays_id?: string
          product_id?: string
          quantite?: number
          seuil_min?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          created_at: string
          id: string
          pays_id: string
          product_id: string
          quantite: number
          raison: string | null
          type: string
          unite: string
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pays_id: string
          product_id: string
          quantite: number
          raison?: string | null
          type: string
          unite: string
          user_name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          pays_id?: string
          product_id?: string
          quantite?: number
          raison?: string | null
          type?: string
          unite?: string
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          client_name: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          created_by_role: string | null
          data: NonNullable<Json>
          decoder_number: string | null
          duration: string | null
          formula: string | null
          id: string
          kind: string
          locality_canton: string | null
          locality_commune: string | null
          locality_name: string | null
          locality_prefecture: string | null
          locality_region: string | null
          pays_id: string
          photo_url: string | null
          refusal_reason: string | null
          status: string
          sub_type: string | null
          updated_at: string
          validation_do_at: string | null
          validation_do_by: string | null
          validation_do_by_name: string | null
          validation_ventes_at: string | null
          validation_ventes_by: string | null
          validation_ventes_by_name: string | null
          voucher_id: string | null
          voucher_number: string | null
        }
        ComputedFields: never
        Insert: {
          client_name: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          created_by_role?: string | null
          data?: NonNullable<Json>
          decoder_number?: string | null
          duration?: string | null
          formula?: string | null
          id?: string
          kind: string
          locality_canton?: string | null
          locality_commune?: string | null
          locality_name?: string | null
          locality_prefecture?: string | null
          locality_region?: string | null
          pays_id: string
          photo_url?: string | null
          refusal_reason?: string | null
          status?: string
          sub_type?: string | null
          updated_at?: string
          validation_do_at?: string | null
          validation_do_by?: string | null
          validation_do_by_name?: string | null
          validation_ventes_at?: string | null
          validation_ventes_by?: string | null
          validation_ventes_by_name?: string | null
          voucher_id?: string | null
          voucher_number?: string | null
        }
        Update: {
          client_name?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          created_by_role?: string | null
          data?: NonNullable<Json>
          decoder_number?: string | null
          duration?: string | null
          formula?: string | null
          id?: string
          kind?: string
          locality_canton?: string | null
          locality_commune?: string | null
          locality_name?: string | null
          locality_prefecture?: string | null
          locality_region?: string | null
          pays_id?: string
          photo_url?: string | null
          refusal_reason?: string | null
          status?: string
          sub_type?: string | null
          updated_at?: string
          validation_do_at?: string | null
          validation_do_by?: string | null
          validation_do_by_name?: string | null
          validation_ventes_at?: string | null
          validation_ventes_by?: string | null
          validation_ventes_by_name?: string | null
          voucher_id?: string | null
          voucher_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      view_settings: {
        Row: {
          column_key: string
          created_at: string
          id: string
          is_visible: boolean
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          column_key: string
          created_at?: string
          id?: string
          is_visible?: boolean
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
          user_id?: string | null
        }
        Update: {
          column_key?: string
          created_at?: string
          id?: string
          is_visible?: boolean
          module_key?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string | null
        }
        Relationships: []
      }
      voucher_formule_prices: {
        Row: {
          formule: Database["public"]["Enums"]["voucher_formule"]
          prix_achat: number
          prix_vente: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          formule: Database["public"]["Enums"]["voucher_formule"]
          prix_achat?: number
          prix_vente?: number
          updated_at?: string
        }
        Update: {
          formule?: Database["public"]["Enums"]["voucher_formule"]
          prix_achat?: number
          prix_vente?: number
          updated_at?: string
        }
        Relationships: []
      }
      vouchers: {
        Row: {
          assigned_at: string | null
          assigned_order_id: string | null
          assigned_to_user_id: string | null
          created_at: string
          expiration_date: string
          formule: Database["public"]["Enums"]["voucher_formule"]
          id: string
          pays_id: string | null
          secret_number: string
          status: Database["public"]["Enums"]["voucher_status"]
          updated_at: string
          value: number
          voucher_number: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_order_id?: string | null
          assigned_to_user_id?: string | null
          created_at?: string
          expiration_date: string
          formule: Database["public"]["Enums"]["voucher_formule"]
          id?: string
          pays_id?: string | null
          secret_number: string
          status?: Database["public"]["Enums"]["voucher_status"]
          updated_at?: string
          value?: number
          voucher_number: string
        }
        Update: {
          assigned_at?: string | null
          assigned_order_id?: string | null
          assigned_to_user_id?: string | null
          created_at?: string
          expiration_date?: string
          formule?: Database["public"]["Enums"]["voucher_formule"]
          id?: string
          pays_id?: string | null
          secret_number?: string
          status?: Database["public"]["Enums"]["voucher_status"]
          updated_at?: string
          value?: number
          voucher_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "vouchers_assigned_order_id_fkey"
            columns: ["assigned_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouchers_pays_id_fkey"
            columns: ["pays_id"]
            isOneToOne: false
            referencedRelation: "pays"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_client_order_allowed: { Args: { _items: Json }; Returns: Json }
      get_user_profile: {
        Args: { _user_id: string }
        Returns: {
          email: string
          first_name: string
          is_active: boolean
          last_name: string
          localite: string
          pays_id: string
          phone: string
        }[]
      }
      get_user_role: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_voucher_manager: { Args: { _user_id: string }; Returns: boolean }
      log_activity: {
        Args: {
          _action: string
          _details: Json
          _entity_id: string
          _entity_label: string
          _module: string
          _pays_id: string
        }
        Returns: undefined
      }
      update_order_with_items: {
        Args: { _items: Json; _order: Json; _order_id: string }
        Returns: number
      }
    }
    Enums: {
      app_role:
        | "manager_general"
        | "directeur_operations"
        | "responsable_operations_pays"
        | "responsable_ventes"
        | "comptable"
        | "responsable_logistique"
        | "vendeur"
        | "client_grossiste"
        | "client_direct"
        | "administrateur"
        | "point_de_vente"
        | "commercial_terrain"
        | "boutique"
        | "responsable_regional"
        | "audit_controle"
      voucher_formule: "friendly" | "queen" | "king"
      voucher_status: "disponible" | "attribue" | "utilise"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: [
        "manager_general",
        "directeur_operations",
        "responsable_operations_pays",
        "responsable_ventes",
        "comptable",
        "responsable_logistique",
        "vendeur",
        "client_grossiste",
        "client_direct",
        "administrateur",
        "point_de_vente",
        "commercial_terrain",
        "boutique",
        "responsable_regional",
        "audit_controle",
      ],
      voucher_formule: ["friendly", "queen", "king"],
      voucher_status: ["disponible", "attribue", "utilise"],
    },
  },
} as const
