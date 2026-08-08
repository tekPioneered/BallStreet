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
  public: {
    Tables: {
      draw_entries: {
        Row: {
          address: string
          created_at: string
          draw_id: number
          id: number
          weight: number
        }
        Insert: {
          address: string
          created_at?: string
          draw_id: number
          id?: number
          weight?: number
        }
        Update: {
          address?: string
          created_at?: string
          draw_id?: number
          id?: number
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "draw_entries_draw_id_fkey"
            columns: ["draw_id"]
            isOneToOne: false
            referencedRelation: "draws"
            referencedColumns: ["id"]
          },
        ]
      }
      draw_prize_items: {
        Row: {
          created_at: string
          draw_id: number
          id: number
          name: string
          ticker: string
          units: number
          value_usd: number
        }
        Insert: {
          created_at?: string
          draw_id: number
          id?: number
          name: string
          ticker: string
          units: number
          value_usd: number
        }
        Update: {
          created_at?: string
          draw_id?: number
          id?: number
          name?: string
          ticker?: string
          units?: number
          value_usd?: number
        }
        Relationships: [
          {
            foreignKeyName: "draw_prize_items_draw_id_fkey"
            columns: ["draw_id"]
            isOneToOne: false
            referencedRelation: "draws"
            referencedColumns: ["id"]
          },
        ]
      }
      draw_seeds: {
        Row: {
          created_at: string
          draw_id: number
          seed: string
        }
        Insert: {
          created_at?: string
          draw_id: number
          seed: string
        }
        Update: {
          created_at?: string
          draw_id?: number
          seed?: string
        }
        Relationships: [
          {
            foreignKeyName: "draw_seeds_draw_id_fkey"
            columns: ["draw_id"]
            isOneToOne: true
            referencedRelation: "draws"
            referencedColumns: ["id"]
          },
        ]
      }
      draws: {
        Row: {
          created_at: string
          drawn_ticker: string | null
          entry_count: number
          flip_value_usd: number | null
          id: number
          is_golden: boolean
          outcome: string
          outcome_chosen_at: string | null
          outcome_deadline: string | null
          prize_value_usd: number
          seed: string | null
          seed_hash: string
          settled_at: string | null
          status: string
          window_end: string
          window_start: string
          winner_address: string | null
        }
        Insert: {
          created_at?: string
          drawn_ticker?: string | null
          entry_count?: number
          flip_value_usd?: number | null
          id?: number
          is_golden?: boolean
          outcome?: string
          outcome_chosen_at?: string | null
          outcome_deadline?: string | null
          prize_value_usd?: number
          seed?: string | null
          seed_hash: string
          settled_at?: string | null
          status?: string
          window_end: string
          window_start: string
          winner_address?: string | null
        }
        Update: {
          created_at?: string
          drawn_ticker?: string | null
          entry_count?: number
          flip_value_usd?: number | null
          id?: number
          is_golden?: boolean
          outcome?: string
          outcome_chosen_at?: string | null
          outcome_deadline?: string | null
          prize_value_usd?: number
          seed?: string | null
          seed_hash?: string
          settled_at?: string | null
          status?: string
          window_end?: string
          window_start?: string
          winner_address?: string | null
        }
        Relationships: []
      }
      golden_day_seeds: {
        Row: {
          created_at: string
          day: string
          seed: string
        }
        Insert: {
          created_at?: string
          day: string
          seed: string
        }
        Update: {
          created_at?: string
          day?: string
          seed?: string
        }
        Relationships: []
      }
      golden_days: {
        Row: {
          created_at: string
          day: string
          golden_hour: number | null
          seed: string | null
          seed_hash: string
        }
        Insert: {
          created_at?: string
          day: string
          golden_hour?: number | null
          seed?: string | null
          seed_hash: string
        }
        Update: {
          created_at?: string
          day?: string
          golden_hour?: number | null
          seed?: string | null
          seed_hash?: string
        }
        Relationships: []
      }
      job_locks: {
        Row: {
          created_at: string
          key: string
          locked_until: string
        }
        Insert: {
          created_at?: string
          key: string
          locked_until: string
        }
        Update: {
          created_at?: string
          key?: string
          locked_until?: string
        }
        Relationships: []
      }
      prize_payouts: {
        Row: {
          confirmed_at: string | null
          created_at: string
          draw_id: number
          error: string | null
          id: number
          mint: string
          status: string
          ticker: string
          tx_signature: string | null
          units: number
          updated_at: string
          value_usd: number
          winner_address: string
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          draw_id: number
          error?: string | null
          id?: number
          mint: string
          status?: string
          ticker: string
          tx_signature?: string | null
          units: number
          updated_at?: string
          value_usd?: number
          winner_address: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          draw_id?: number
          error?: string | null
          id?: number
          mint?: string
          status?: string
          ticker?: string
          tx_signature?: string | null
          units?: number
          updated_at?: string
          value_usd?: number
          winner_address?: string
        }
        Relationships: [
          {
            foreignKeyName: "prize_payouts_draw_id_fkey"
            columns: ["draw_id"]
            isOneToOne: false
            referencedRelation: "draws"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_ops: {
        Row: {
          created_at: string
          draw_id: number | null
          error: string | null
          id: number
          kind: string
          mint: string | null
          sol_amount: number | null
          status: string
          ticker: string | null
          tx_signature: string | null
          units: number | null
          updated_at: string
          usd_amount: number | null
        }
        Insert: {
          created_at?: string
          draw_id?: number | null
          error?: string | null
          id?: number
          kind: string
          mint?: string | null
          sol_amount?: number | null
          status?: string
          ticker?: string | null
          tx_signature?: string | null
          units?: number | null
          updated_at?: string
          usd_amount?: number | null
        }
        Update: {
          created_at?: string
          draw_id?: number | null
          error?: string | null
          id?: number
          kind?: string
          mint?: string | null
          sol_amount?: number | null
          status?: string
          ticker?: string | null
          tx_signature?: string | null
          units?: number | null
          updated_at?: string
          usd_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "treasury_ops_draw_id_fkey"
            columns: ["draw_id"]
            isOneToOne: false
            referencedRelation: "draws"
            referencedColumns: ["id"]
          },
        ]
      }
      vault_holdings: {
        Row: {
          cost_basis_usd: number
          created_at: string
          id: number
          name: string
          ticker: string
          units: number
          updated_at: string
        }
        Insert: {
          cost_basis_usd?: number
          created_at?: string
          id?: number
          name: string
          ticker: string
          units?: number
          updated_at?: string
        }
        Update: {
          cost_basis_usd?: number
          created_at?: string
          id?: number
          name?: string
          ticker?: string
          units?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_job_lock: {
        Args: { _key: string; _seconds: number }
        Returns: boolean
      }
      draw_entry_share: {
        Args: { _address: string; _draw_id: number }
        Returns: number
      }
      draw_entry_stats: {
        Args: { _draw_id: number }
        Returns: {
          entry_count: number
          total_weight: number
        }[]
      }
      draw_top_holders: {
        Args: { _draw_id: number; _limit?: number }
        Returns: {
          address: string
          weight: number
        }[]
      }
      pick_entry_at: {
        Args: { _draw_id: number; _fraction: number }
        Returns: string
      }
      protocol_stats: {
        Args: never
        Returns: {
          biggest_usd: number
          draws: number
          paid_usd: number
        }[]
      }
      release_job_lock: { Args: { _key: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
