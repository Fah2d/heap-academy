import "server-only";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      chapters: {
        Row: {
          course_id: string;
          id: string;
          position: number;
          summary: string;
          summary_ar: string | null;
          title: string;
          title_ar: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          id?: string;
          position?: number;
          summary?: string;
          summary_ar?: string | null;
          title: string;
          title_ar?: string | null;
          updated_at?: string;
        };
        Update: {
          course_id?: string;
          id?: string;
          position?: number;
          summary?: string;
          summary_ar?: string | null;
          title?: string;
          title_ar?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapters_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ];
      };
      completions: {
        Row: {
          code: string;
          completed_at: string;
          lesson_id: string;
          user_id: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          code?: string;
          completed_at?: string;
          lesson_id: string;
          user_id: string;
          xp: number;
        };
        Update: {
          code?: string;
          completed_at?: string;
          lesson_id?: string;
          user_id?: string;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "completions_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      cosmetics: {
        Row: {
          active: boolean;
          id: string;
          kind: string;
          position: number;
          price: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          id: string;
          kind: string;
          position: number;
          price: number;
        };
        Update: {
          active?: boolean;
          id?: string;
          kind?: string;
          position?: number;
          price?: number;
        };
        Relationships: [];
      };
      courses: {
        Row: {
          announced: boolean;
          created_at: string;
          id: string;
          level: string;
          outcomes: NonNullable<Json>;
          outcomes_ar: Json | null;
          position: number;
          slug: string;
          status: string;
          summary: string;
          summary_ar: string | null;
          title: string;
          title_ar: string | null;
          track: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          announced?: boolean;
          created_at?: string;
          id?: string;
          level?: string;
          outcomes?: NonNullable<Json>;
          outcomes_ar?: Json | null;
          position?: number;
          slug: string;
          status?: string;
          summary: string;
          summary_ar?: string | null;
          title: string;
          title_ar?: string | null;
          track?: string;
          updated_at?: string;
        };
        Update: {
          announced?: boolean;
          created_at?: string;
          id?: string;
          level?: string;
          outcomes?: NonNullable<Json>;
          outcomes_ar?: Json | null;
          position?: number;
          slug?: string;
          status?: string;
          summary?: string;
          summary_ar?: string | null;
          title?: string;
          title_ar?: string | null;
          track?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lesson_solutions: {
        Row: {
          lesson_id: string;
          solution_code: string;
          updated_at: string;
          wrong_answers: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          lesson_id: string;
          solution_code?: string;
          updated_at?: string;
          wrong_answers?: NonNullable<Json>;
        };
        Update: {
          lesson_id?: string;
          solution_code?: string;
          updated_at?: string;
          wrong_answers?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_solutions_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: true;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lessons: {
        Row: {
          chapter_id: string;
          course_id: string;
          created_at: string;
          gradable_changed_at: string;
          hints: NonNullable<Json>;
          hints_ar: Json | null;
          id: string;
          instructions_md: string;
          instructions_md_ar: string | null;
          position: number;
          published_at: string | null;
          slug: string;
          starter_code: string;
          status: string;
          tests: NonNullable<Json>;
          title: string;
          title_ar: string | null;
          updated_at: string;
          validated_at: string | null;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          course_id: string;
          created_at?: string;
          gradable_changed_at?: string;
          hints?: NonNullable<Json>;
          hints_ar?: Json | null;
          id?: string;
          instructions_md?: string;
          instructions_md_ar?: string | null;
          position?: number;
          published_at?: string | null;
          slug: string;
          starter_code?: string;
          status?: string;
          tests?: NonNullable<Json>;
          title: string;
          title_ar?: string | null;
          updated_at?: string;
          validated_at?: string | null;
          xp?: number;
        };
        Update: {
          chapter_id?: string;
          course_id?: string;
          created_at?: string;
          gradable_changed_at?: string;
          hints?: NonNullable<Json>;
          hints_ar?: Json | null;
          id?: string;
          instructions_md?: string;
          instructions_md_ar?: string | null;
          position?: number;
          published_at?: string | null;
          slug?: string;
          starter_code?: string;
          status?: string;
          tests?: NonNullable<Json>;
          title?: string;
          title_ar?: string | null;
          updated_at?: string;
          validated_at?: string | null;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "lessons_chapter_id_course_id_fkey";
            columns: ["chapter_id", "course_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id", "course_id"];
          },
          {
            foreignKeyName: "lessons_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          frame: string | null;
          leaderboard_blocked: boolean;
          on_leaderboard: boolean;
          time_zone: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          frame?: string | null;
          leaderboard_blocked?: boolean;
          on_leaderboard?: boolean;
          time_zone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          frame?: string | null;
          leaderboard_blocked?: boolean;
          on_leaderboard?: boolean;
          time_zone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_frame_fkey";
            columns: ["frame"];
            isOneToOne: false;
            referencedRelation: "cosmetics";
            referencedColumns: ["id"];
          },
        ];
      };
      purchases: {
        Row: {
          cosmetic_id: string;
          price: number;
          purchased_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cosmetic_id: string;
          price: number;
          purchased_at?: string;
          user_id: string;
        };
        Update: {
          cosmetic_id?: string;
          price?: number;
          purchased_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchases_cosmetic_id_fkey";
            columns: ["cosmetic_id"];
            isOneToOne: false;
            referencedRelation: "cosmetics";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_leaderboard: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked: boolean;
          display_name: string;
          frame: string;
          picture_path: string;
          place: number;
          user_id: string;
          xp: number;
        }[];
      };
      buy_cosmetic: { Args: { cosmetic: string }; Returns: string };
      count_action: {
        Args: { action_name: string; client_address: string; max_hits: number; signature: string };
        Returns: boolean;
      };
      count_avatar_change: { Args: Record<PropertyKey, never>; Returns: boolean };
      count_frame_change: { Args: Record<PropertyKey, never>; Returns: boolean };
      count_leaderboard_change: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_on_admin_list: { Args: Record<PropertyKey, never>; Returns: boolean };
      leaderboard: {
        Args: Record<PropertyKey, never>;
        Returns: {
          display_name: string;
          frame: string;
          picture_path: string;
          place: number;
          user_id: string;
          xp: number;
        }[];
      };
      leaderboard_standing: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked: boolean;
          name_shown: boolean;
          on_leaderboard: boolean;
          place: number;
          xp: number;
        }[];
      };
      lesson_completion_counts: {
        Args: { p_days?: number };
        Returns: {
          completions: number;
          lesson_id: string;
          recent_completions: number;
        }[];
      };
      reorder_chapters: {
        Args: { p_chapter_ids: string[]; p_course_id: string };
        Returns: undefined;
      };
      reorder_courses: { Args: { p_course_ids: string[] }; Returns: undefined };
      reorder_lessons: {
        Args: { p_chapter_id: string; p_lesson_ids: string[] };
        Returns: undefined;
      };
      save_lesson: {
        Args: {
          p_chapter_id: string;
          p_hints: Json;
          p_instructions_md: string;
          p_lesson_id: string;
          p_loaded_updated_at: string;
          p_position: number;
          p_slug: string;
          p_solution_code: string;
          p_starter_code: string;
          p_status?: string;
          p_tests: Json;
          p_title: string;
          p_translation?: Json;
          p_validated: boolean;
          p_wrong_answers: Json;
          p_xp: number;
        };
        Returns: string;
      };
      set_leaderboard_block: { Args: { blocked: boolean; target: string }; Returns: boolean };
      wear_frame: { Args: { cosmetic?: string }; Returns: string };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
