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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_transactions: {
        Row: {
          account_id: string
          affects_partner: boolean
          amount: number
          balance_after: number | null
          business_partner_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          document_id: string | null
          id: string
          operation_key: string | null
          related_account_id: string | null
          reversal_of_transaction_id: string | null
          status: Database["public"]["Enums"]["account_tx_status"]
          transaction_date: string
          transfer_group_id: string | null
          type: Database["public"]["Enums"]["account_tx_type"]
        }
        ComputedFields: never
        Insert: {
          account_id: string
          affects_partner?: boolean
          amount: number
          balance_after?: number | null
          business_partner_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          document_id?: string | null
          id?: string
          operation_key?: string | null
          related_account_id?: string | null
          reversal_of_transaction_id?: string | null
          status?: Database["public"]["Enums"]["account_tx_status"]
          transaction_date?: string
          transfer_group_id?: string | null
          type: Database["public"]["Enums"]["account_tx_type"]
        }
        Update: {
          account_id?: string
          affects_partner?: boolean
          amount?: number
          balance_after?: number | null
          business_partner_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          document_id?: string | null
          id?: string
          operation_key?: string | null
          related_account_id?: string | null
          reversal_of_transaction_id?: string | null
          status?: Database["public"]["Enums"]["account_tx_status"]
          transaction_date?: string
          transfer_group_id?: string | null
          type?: Database["public"]["Enums"]["account_tx_type"]
        }
        Relationships: [
          {
            foreignKeyName: "account_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_business_partner_id_fkey"
            columns: ["business_partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_related_account_id_fkey"
            columns: ["related_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_reversal_of_transaction_id_fkey"
            columns: ["reversal_of_transaction_id"]
            isOneToOne: false
            referencedRelation: "account_running_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_reversal_of_transaction_id_fkey"
            columns: ["reversal_of_transaction_id"]
            isOneToOne: false
            referencedRelation: "account_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          allow_negative: boolean
          balance: number
          company_id: string
          created_at: string
          currency: string
          id: string
          is_active: boolean
          name: string
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_negative?: boolean
          balance?: number
          company_id: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          name: string
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
        }
        Update: {
          allow_negative?: boolean
          balance?: number
          company_id?: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          name?: string
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          by_platform_admin: boolean
          company_id: string
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          by_platform_admin?: boolean
          company_id: string
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          by_platform_admin?: boolean
          company_id?: string
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      business_partners: {
        Row: {
          address: string | null
          balance: number
          company_id: string
          created_at: string
          credit_limit: number
          currency: string
          discount1: number
          discount2: number
          discount3: number
          discount4: number
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          tax_number: string | null
          tax_office: string | null
          type: Database["public"]["Enums"]["partner_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          balance?: number
          company_id: string
          created_at?: string
          credit_limit?: number
          currency?: string
          discount1?: number
          discount2?: number
          discount3?: number
          discount4?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          tax_number?: string | null
          tax_office?: string | null
          type?: Database["public"]["Enums"]["partner_type"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          balance?: number
          company_id?: string
          created_at?: string
          credit_limit?: number
          currency?: string
          discount1?: number
          discount2?: number
          discount3?: number
          discount4?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          tax_number?: string | null
          tax_office?: string | null
          type?: Database["public"]["Enums"]["partner_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_partners_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          tax_number: string | null
          tax_office: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          tax_number?: string | null
          tax_office?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          tax_number?: string | null
          tax_office?: string | null
        }
        Relationships: []
      }
      company_backups: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          payload: NonNullable<Json>
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "company_backups_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_member_permissions: {
        Row: {
          company_id: string
          permissions: string[]
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          permissions?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          permissions?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_member_permissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          id: string
          is_platform_guest: boolean
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          is_platform_guest?: boolean
          role?: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          is_platform_guest?: boolean
          role?: Database["public"]["Enums"]["company_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          address: string
          company_id: string
          document_prefixes: NonNullable<Json>
          email: string
          id: string
          invoice_footer: string
          phone: string
          receipt_footer: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          company_id: string
          document_prefixes?: NonNullable<Json>
          email?: string
          id?: string
          invoice_footer?: string
          phone?: string
          receipt_footer?: string
          updated_at?: string
        }
        Update: {
          address?: string
          company_id?: string
          document_prefixes?: NonNullable<Json>
          email?: string
          id?: string
          invoice_footer?: string
          phone?: string
          receipt_footer?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_notes: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          delivery_date: string
          description: string | null
          document_id: string
          id: string
          number: string
          operation_key: string
          recipient: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          delivery_date?: string
          description?: string | null
          document_id: string
          id?: string
          number: string
          operation_key: string
          recipient?: string | null
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          delivery_date?: string
          description?: string | null
          document_id?: string
          id?: string
          number?: string
          operation_key?: string
          recipient?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_notes_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      dev_import_statements: {
        Row: {
          seq: number
          stmt: string
        }
        ComputedFields: never
        Insert: {
          seq: number
          stmt: string
        }
        Update: {
          seq?: number
          stmt?: string
        }
        Relationships: []
      }
      document_items: {
        Row: {
          company_id: string
          cost_unit_try: number | null
          created_at: string
          discount_rate: number
          discount_rate2: number
          discount_rate3: number
          discount_rate4: number
          document_id: string
          fx_currency: string | null
          fx_rate: number | null
          fx_unit_price: number | null
          id: string
          product_id: string
          product_name_snapshot: string | null
          product_sku_snapshot: string | null
          product_unit_snapshot: string | null
          quantity: number
          total: number
          unit_price: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          cost_unit_try?: number | null
          created_at?: string
          discount_rate?: number
          discount_rate2?: number
          discount_rate3?: number
          discount_rate4?: number
          document_id: string
          fx_currency?: string | null
          fx_rate?: number | null
          fx_unit_price?: number | null
          id?: string
          product_id: string
          product_name_snapshot?: string | null
          product_sku_snapshot?: string | null
          product_unit_snapshot?: string | null
          quantity: number
          total?: number
          unit_price?: number
          vat_rate?: number
        }
        Update: {
          company_id?: string
          cost_unit_try?: number | null
          created_at?: string
          discount_rate?: number
          discount_rate2?: number
          discount_rate3?: number
          discount_rate4?: number
          document_id?: string
          fx_currency?: string | null
          fx_rate?: number | null
          fx_unit_price?: number | null
          id?: string
          product_id?: string
          product_name_snapshot?: string | null
          product_sku_snapshot?: string | null
          product_unit_snapshot?: string | null
          quantity?: number
          total?: number
          unit_price?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      document_sequences: {
        Row: {
          company_id: string
          doc_type: string
          last_value: number
          year: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          doc_type: string
          last_value?: number
          year: number
        }
        Update: {
          company_id?: string
          doc_type?: string
          last_value?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_sequences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          business_partner_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          discount_total: number
          doc_date: string
          doc_number: string
          due_date: string | null
          exchange_rate: number
          grand_total: number
          id: string
          operation_key: string | null
          paid_amount: number
          source_document_id: string | null
          status: Database["public"]["Enums"]["document_status"]
          subtotal: number
          type: Database["public"]["Enums"]["document_type"]
          updated_at: string
          vat_total: number
        }
        ComputedFields: never
        Insert: {
          business_partner_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          discount_total?: number
          doc_date?: string
          doc_number: string
          due_date?: string | null
          exchange_rate?: number
          grand_total?: number
          id?: string
          operation_key?: string | null
          paid_amount?: number
          source_document_id?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          type: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          vat_total?: number
        }
        Update: {
          business_partner_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          discount_total?: number
          doc_date?: string
          doc_number?: string
          due_date?: string | null
          exchange_rate?: number
          grand_total?: number
          id?: string
          operation_key?: string | null
          paid_amount?: number
          source_document_id?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          type?: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          vat_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_business_partner_id_fkey"
            columns: ["business_partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_payments: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          id: string
          kind: string
          operation_key: string
          payment_date: string
          status: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          id?: string
          kind: string
          operation_key: string
          payment_date?: string
          status?: string
          transaction_id: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          id?: string
          kind?: string
          operation_key?: string
          payment_date?: string
          status?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_payments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_payments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "account_running_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_payments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "account_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_private: {
        Row: {
          company_id: string
          employee_id: string
          iban: string | null
          national_id: string | null
          salary: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          employee_id: string
          iban?: string | null
          national_id?: string | null
          salary?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          employee_id?: string
          iban?: string | null
          national_id?: string | null
          salary?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_private_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_private_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          company_id: string
          created_at: string
          email: string | null
          hire_date: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          title: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          email?: string | null
          hire_date?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          title?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          email?: string | null
          hire_date?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          title?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_rates: {
        Row: {
          created_at: string
          currency: string
          forex_buying: number | null
          forex_selling: number
          id: string
          rate_date: string
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          forex_buying?: number | null
          forex_selling: number
          id?: string
          rate_date: string
          source?: string
        }
        Update: {
          created_at?: string
          currency?: string
          forex_buying?: number | null
          forex_selling?: number
          id?: string
          rate_date?: string
          source?: string
        }
        Relationships: []
      }
      inventory_count_items: {
        Row: {
          company_id: string
          count_id: string
          counted_quantity: number
          expected_quantity: number
          id: string
          movement_id: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          count_id: string
          counted_quantity: number
          expected_quantity: number
          id?: string
          movement_id?: string | null
          product_id: string
        }
        Update: {
          company_id?: string
          count_id?: string
          counted_quantity?: number
          expected_quantity?: number
          id?: string
          movement_id?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_count_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "inventory_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_counts: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          operation_key: string
          status: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          operation_key: string
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          operation_key?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_counts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      license_payments: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          created_by: string | null
          extended_days: number
          id: string
          note: string | null
          paid_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          created_by?: string | null
          extended_days?: number
          id?: string
          note?: string | null
          paid_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          created_by?: string | null
          extended_days?: number
          id?: string
          note?: string | null
          paid_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_requests: {
        Row: {
          company_id: string
          created_at: string
          id: string
          kind: string
          operation_key: string
          payload: NonNullable<Json>
          result_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          kind: string
          operation_key: string
          payload: NonNullable<Json>
          result_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          kind?: string
          operation_key?: string
          payload?: NonNullable<Json>
          result_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_notes: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          done: boolean
          due_date: string | null
          id: string
          kind: string
          partner_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          company_id: string
          created_at?: string
          created_by?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          kind?: string
          partner_id: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          kind?: string
          partner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_notes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_openings: {
        Row: {
          amount: number
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          operation_key: string
          partner_id: string
          status: string
          transaction_date: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          operation_key: string
          partner_id: string
          status?: string
          transaction_date?: string
        }
        Update: {
          amount?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          operation_key?: string
          partner_id?: string
          status?: string
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_openings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_openings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_transfers: {
        Row: {
          amount: number
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          from_partner_id: string
          id: string
          operation_key: string
          status: string
          to_partner_id: string
          transaction_date: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_partner_id: string
          id?: string
          operation_key: string
          status?: string
          to_partner_id: string
          transaction_date?: string
        }
        Update: {
          amount?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_partner_id?: string
          id?: string
          operation_key?: string
          status?: string
          to_partner_id?: string
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_transfers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_transfers_from_partner_id_fkey"
            columns: ["from_partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_transfers_to_partner_id_fkey"
            columns: ["to_partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_instruments: {
        Row: {
          amount: number
          bank: string | null
          company_id: string
          created_at: string
          direction: string
          document_id: string
          due_date: string
          id: string
          kind: string
          operation_key: string
          reference: string
          status: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank?: string | null
          company_id: string
          created_at?: string
          direction: string
          document_id: string
          due_date: string
          id?: string
          kind: string
          operation_key: string
          reference: string
          status?: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          bank?: string | null
          company_id?: string
          created_at?: string
          direction?: string
          document_id?: string
          due_date?: string
          id?: string
          kind?: string
          operation_key?: string
          reference?: string
          status?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_instruments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_instruments_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_instruments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "account_running_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_instruments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "account_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      pre_registrations: {
        Row: {
          access_mail_sent_at: string | null
          address: string
          city: string
          company_id: string | null
          company_name: string
          contact_name: string
          created_at: string
          district: string
          email: string
          id: string
          interested_apps: string[]
          note: string
          operation_key: string
          phone: string
          provision_user_id: string
          request_hash: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tax_number: string
          tax_office: string
        }
        ComputedFields: never
        Insert: {
          access_mail_sent_at?: string | null
          address: string
          city: string
          company_id?: string | null
          company_name: string
          contact_name: string
          created_at?: string
          district: string
          email: string
          id?: string
          interested_apps?: string[]
          note?: string
          operation_key: string
          phone: string
          provision_user_id?: string
          request_hash?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tax_number: string
          tax_office: string
        }
        Update: {
          access_mail_sent_at?: string | null
          address?: string
          city?: string
          company_id?: string | null
          company_name?: string
          contact_name?: string
          created_at?: string
          district?: string
          email?: string
          id?: string
          interested_apps?: string[]
          note?: string
          operation_key?: string
          phone?: string
          provision_user_id?: string
          request_hash?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tax_number?: string
          tax_office?: string
        }
        Relationships: [
          {
            foreignKeyName: "pre_registrations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_catalog_options: {
        Row: {
          company_id: string
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          id?: string
          kind: string
          name: string
        }
        Update: {
          company_id?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_catalog_options_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_cross_codes: {
        Row: {
          code: string
          company_id: string
          id: string
          kind: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          company_id: string
          id?: string
          kind: string
          product_id: string
        }
        Update: {
          code?: string
          company_id?: string
          id?: string
          kind?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_cross_codes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_cross_codes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          caption: string | null
          company_id: string
          created_at: string
          id: string
          product_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          company_id: string
          created_at?: string
          id?: string
          product_id: string
          storage_path: string
        }
        Update: {
          caption?: string | null
          company_id?: string
          created_at?: string
          id?: string
          product_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_oem_codes: {
        Row: {
          code: string
          company_id: string
          created_at: string
          id: string
          normalized_code: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          company_id: string
          created_at?: string
          id?: string
          normalized_code?: never
          product_id: string
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          id?: string
          normalized_code?: never
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_oem_codes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_oem_codes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_suppliers: {
        Row: {
          business_partner_id: string
          company_id: string
          currency: string
          id: string
          last_purchase_price: number
          product_id: string
          supplier_code: string | null
        }
        ComputedFields: never
        Insert: {
          business_partner_id: string
          company_id: string
          currency?: string
          id?: string
          last_purchase_price?: number
          product_id: string
          supplier_code?: string | null
        }
        Update: {
          business_partner_id?: string
          company_id?: string
          currency?: string
          id?: string
          last_purchase_price?: number
          product_id?: string
          supplier_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_suppliers_business_partner_id_fkey"
            columns: ["business_partner_id"]
            isOneToOne: false
            referencedRelation: "business_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_suppliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_suppliers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          brand: string | null
          category: string | null
          company_id: string
          cost_currency: string
          created_at: string
          critical_stock_level: number
          currency: string
          description: string | null
          id: string
          is_active: boolean
          min_profit_percent: number
          name: string
          pricing_mode: string
          purchase_discount1: number
          purchase_discount2: number
          purchase_discount3: number
          purchase_discount4: number
          purchase_price: number
          quantity: number
          sale_price: number
          shelf_location: string | null
          sku: string
          target_profit_percent: number
          unit: string
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          category?: string | null
          company_id: string
          cost_currency?: string
          created_at?: string
          critical_stock_level?: number
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          min_profit_percent?: number
          name: string
          pricing_mode?: string
          purchase_discount1?: number
          purchase_discount2?: number
          purchase_discount3?: number
          purchase_discount4?: number
          purchase_price?: number
          quantity?: number
          sale_price?: number
          shelf_location?: string | null
          sku: string
          target_profit_percent?: number
          unit?: string
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          category?: string | null
          company_id?: string
          cost_currency?: string
          created_at?: string
          critical_stock_level?: number
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          min_profit_percent?: number
          name?: string
          pricing_mode?: string
          purchase_discount1?: number
          purchase_discount2?: number
          purchase_discount3?: number
          purchase_discount4?: number
          purchase_price?: number
          quantity?: number
          sale_price?: number
          shelf_location?: string | null
          sku?: string
          target_profit_percent?: number
          unit?: string
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          balance_after: number
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          document_id: string | null
          id: string
          movement_date: string
          operation_key: string | null
          product_id: string
          quantity: number
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        ComputedFields: never
        Insert: {
          balance_after: number
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          movement_date?: string
          operation_key?: string | null
          product_id: string
          quantity: number
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Update: {
          balance_after?: number
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          movement_date?: string
          operation_key?: string | null
          product_id?: string
          quantity?: number
          type?: Database["public"]["Enums"]["stock_movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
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
      system_backups: {
        Row: {
          backup_type: string
          completed_at: string
          id: string
          size_bytes: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          backup_type: string
          completed_at?: string
          id?: string
          size_bytes?: number | null
          status?: string
        }
        Update: {
          backup_type?: string
          completed_at?: string
          id?: string
          size_bytes?: number | null
          status?: string
        }
        Relationships: []
      }
      tenant_licenses: {
        Row: {
          apps: string[]
          catalog_version: number
          company_id: string
          expires_at: string | null
          max_products: number
          max_users: number
          modules: string[]
          plan: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apps?: string[]
          catalog_version?: number
          company_id: string
          expires_at?: string | null
          max_products?: number
          max_users?: number
          modules?: string[]
          plan?: string
          updated_at?: string
        }
        Update: {
          apps?: string[]
          catalog_version?: number
          company_id?: string
          expires_at?: string | null
          max_products?: number
          max_users?: number
          modules?: string[]
          plan?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_licenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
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
      warehouse_stock: {
        Row: {
          company_id: string
          product_id: string
          quantity: number
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          product_id: string
          quantity?: number
          warehouse_id: string
        }
        Update: {
          company_id?: string
          product_id?: string
          quantity?: number
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_stock_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_stock_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_transfers: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          from_warehouse_id: string | null
          id: string
          operation_key: string
          product_id: string
          quantity: number
          to_warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_warehouse_id?: string | null
          id?: string
          operation_key: string
          product_id: string
          quantity: number
          to_warehouse_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_warehouse_id?: string | null
          id?: string
          operation_key?: string
          product_id?: string
          quantity?: number
          to_warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_transfers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transfers_from_warehouse_id_fkey"
            columns: ["from_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transfers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_transfers_to_warehouse_id_fkey"
            columns: ["to_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      account_running_balances: {
        Row: {
          account_id: string | null
          company_id: string | null
          id: string | null
          running_balance: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "account_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      account_cancel_transaction: {
        Args: { _reason: string; _transaction_id: string }
        Returns: undefined
      }
      account_post: {
        Args: {
          _account_id: string
          _amount: number
          _business_partner_id?: string
          _description: string
          _operation_key: string
          _transaction_date?: string
          _type: Database["public"]["Enums"]["account_tx_type"]
        }
        Returns: string
      }
      account_transfer: {
        Args: {
          _amount: number
          _description: string
          _from_account_id: string
          _operation_key: string
          _to_account_id: string
          _transaction_date?: string
        }
        Returns: string
      }
      company_backup_create: {
        Args: { _company_id: string; _name: string }
        Returns: string
      }
      company_backup_export: { Args: { _backup_id: string }; Returns: Json }
      company_backup_import: {
        Args: { _company_id: string; _name: string; _payload: Json }
        Returns: string
      }
      company_backup_restore: {
        Args: { _backup_id: string; _name: string; _operation_key: string }
        Returns: string
      }
      company_feature_enabled: {
        Args: { _company_id: string; _feature: string }
        Returns: boolean
      }
      company_member_list: {
        Args: { _company_id: string }
        Returns: {
          email: string
          id: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }[]
      }
      company_member_permissions_list: {
        Args: { _company_id: string }
        Returns: {
          customized: boolean
          permissions: string[]
          user_id: string
        }[]
      }
      company_member_permissions_set: {
        Args: { _company_id: string; _permissions: string[]; _user_id: string }
        Returns: undefined
      }
      company_member_remove: {
        Args: { _company_id: string; _user_id: string }
        Returns: undefined
      }
      company_member_save: {
        Args: {
          _company_id: string
          _email: string
          _role: Database["public"]["Enums"]["company_role"]
        }
        Returns: undefined
      }
      create_company: {
        Args: { _name: string; _tax_number?: string; _tax_office?: string }
        Returns: string
      }
      default_doc_prefix: { Args: { _type: string }; Returns: string }
      default_role_permissions: {
        Args: { _role: Database["public"]["Enums"]["company_role"] }
        Returns: string[]
      }
      delivery_note_create: {
        Args: {
          _address: string
          _date: string
          _description: string
          _document_id: string
          _operation_key: string
          _recipient: string
        }
        Returns: string
      }
      document_cancel: {
        Args: { _document_id: string; _reason: string }
        Returns: undefined
      }
      document_convert: {
        Args: {
          _operation_key: string
          _source_id: string
          _target_type: Database["public"]["Enums"]["document_type"]
        }
        Returns: string
      }
      document_create: {
        Args: {
          _approve?: boolean
          _business_partner_id: string
          _company_id: string
          _description: string
          _doc_date: string
          _due_date: string
          _items: Json
          _operation_key: string
          _type: Database["public"]["Enums"]["document_type"]
        }
        Returns: string
      }
      document_pay: {
        Args: {
          _account_id: string
          _amount: number
          _description?: string
          _document_id: string
          _operation_key: string
        }
        Returns: string
      }
      document_return_create: {
        Args: {
          _description?: string
          _lines: Json
          _operation_key: string
          _source_id: string
        }
        Returns: string
      }
      employee_link_user: {
        Args: { _employee_id: string; _user_id: string }
        Returns: undefined
      }
      employee_pay: {
        Args: {
          _account_id: string
          _amount: number
          _date: string
          _description: string
          _employee_id: string
          _kind: string
          _operation_key: string
        }
        Returns: string
      }
      fx_rate_on: { Args: { _at: string; _currency: string }; Returns: number }
      has_company_permission: {
        Args: { _company_id: string; _permission: string }
        Returns: boolean
      }
      has_company_role: {
        Args: {
          _company_id: string
          _roles: Database["public"]["Enums"]["company_role"][]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      instrument_action: {
        Args: {
          _account_id?: string
          _action: string
          _id: string
          _operation_key?: string
        }
        Returns: undefined
      }
      instrument_create: {
        Args: {
          _amount: number
          _bank: string
          _document_id: string
          _due_date: string
          _kind: string
          _operation_key: string
          _reference: string
        }
        Returns: string
      }
      inventory_count_post: {
        Args: {
          _company_id: string
          _description: string
          _items: Json
          _name: string
          _operation_key: string
        }
        Returns: string
      }
      is_company_member: { Args: { _company_id: string }; Returns: boolean }
      member_permissions: {
        Args: { _company_id: string; _user_id: string }
        Returns: string[]
      }
      my_company_permissions: {
        Args: { _company_id: string }
        Returns: string[]
      }
      next_document_number: {
        Args: { _at: string; _company_id: string; _type: string }
        Returns: string
      }
      operation_begin: {
        Args: {
          _company_id: string
          _key: string
          _kind: string
          _payload: Json
        }
        Returns: string
      }
      partner_delete: { Args: { _partner_id: string }; Returns: string }
      partner_opening_cancel: {
        Args: { _opening_id: string; _reason: string }
        Returns: undefined
      }
      partner_opening_post: {
        Args: {
          _amount: number
          _date: string
          _description: string
          _operation_key: string
          _partner_id: string
        }
        Returns: string
      }
      partner_payment_post: {
        Args: {
          _account_id: string
          _amount: number
          _date: string
          _description: string
          _fifo: boolean
          _inflow: boolean
          _operation_key: string
          _partner_id: string
        }
        Returns: Json
      }
      partner_transfer: {
        Args: {
          _amount: number
          _date: string
          _description: string
          _from_partner_id: string
          _operation_key: string
          _to_partner_id: string
        }
        Returns: string
      }
      partner_transfer_cancel: {
        Args: { _reason: string; _transfer_id: string }
        Returns: undefined
      }
      permission_catalog: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      platform_company_delete: {
        Args: { _company_id: string }
        Returns: undefined
      }
      platform_enter_company: {
        Args: { _company_id: string }
        Returns: undefined
      }
      platform_exit_company: {
        Args: { _company_id: string }
        Returns: undefined
      }
      platform_license_extend: {
        Args: { _company_id: string; _days: number }
        Returns: string
      }
      platform_license_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          company_name: string
          created_at: string
          expires_at: string
          is_guest: boolean
          last_payment_at: string
          max_products: number
          max_users: number
          modules: string[]
          owner_email: string
          plan: string
          product_count: number
          total_paid: number
          user_count: number
        }[]
      }
      platform_license_set: {
        Args: {
          _apps: string[]
          _company_id: string
          _expires_at: string
          _max_products: number
          _max_users: number
          _modules: string[]
          _plan: string
        }
        Returns: undefined
      }
      platform_license_update: {
        Args: {
          _company_id: string
          _expires_at: string
          _max_products: number
          _max_users: number
          _modules: string[]
          _plan: string
        }
        Returns: undefined
      }
      platform_license_validate: {
        Args: {
          _apps: string[]
          _max_products: number
          _max_users: number
          _modules: string[]
        }
        Returns: undefined
      }
      platform_payment_record: {
        Args: {
          _amount: number
          _company_id: string
          _extend_days: number
          _note: string
          _paid_at: string
        }
        Returns: string
      }
      pos_checkout: {
        Args: {
          _account_id: string
          _company_id: string
          _items: Json
          _operation_key: string
          _partner_id: string
        }
        Returns: string
      }
      pos_sale_post: {
        Args: {
          _account_id: string
          _company_id: string
          _description?: string
          _items: Json
          _operation_key: string
          _partner_id: string
        }
        Returns: string
      }
      pre_registration_approve: {
        Args: {
          _actor: string
          _apps: string[]
          _expires_at: string
          _id: string
          _max_products: number
          _max_users: number
          _modules: string[]
          _plan: string
        }
        Returns: string
      }
      pre_registration_reject: {
        Args: { _id: string; _reason: string }
        Returns: undefined
      }
      pre_registration_submit: {
        Args: { _operation_key: string; _payload: Json; _request_hash: string }
        Returns: undefined
      }
      product_delete: { Args: { _product_id: string }; Returns: string }
      profit_report: {
        Args: { _company_id: string; _from: string; _to: string }
        Returns: Json
      }
      search_products: {
        Args: { _company_id: string; _q: string }
        Returns: {
          barcode: string | null
          brand: string | null
          category: string | null
          company_id: string
          cost_currency: string
          created_at: string
          critical_stock_level: number
          currency: string
          description: string | null
          id: string
          is_active: boolean
          min_profit_percent: number
          name: string
          pricing_mode: string
          purchase_discount1: number
          purchase_discount2: number
          purchase_discount3: number
          purchase_discount4: number
          purchase_price: number
          quantity: number
          sale_price: number
          shelf_location: string | null
          sku: string
          target_profit_percent: number
          unit: string
          updated_at: string
          vat_rate: number
        }[]
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      stock_adjust: {
        Args: {
          _description: string
          _operation_key: string
          _product_id: string
          _quantity: number
          _type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Returns: string
      }
      warehouse_transfer: {
        Args: {
          _description: string
          _from: string
          _operation_key: string
          _product_id: string
          _quantity: number
          _to: string
        }
        Returns: string
      }
    }
    Enums: {
      account_tx_status: "active" | "cancelled"
      account_tx_type:
        | "opening"
        | "income"
        | "expense"
        | "transfer_in"
        | "transfer_out"
        | "collection"
        | "payment"
        | "reversal"
      account_type: "cash" | "bank" | "credit_card" | "other"
      app_role: "platform_admin"
      company_role: "owner" | "admin" | "member"
      document_status:
        | "draft"
        | "sent"
        | "approved"
        | "rejected"
        | "cancelled"
        | "paid"
        | "completed"
        | "partially_paid"
      document_type:
        | "sale_invoice"
        | "purchase_invoice"
        | "sale_order"
        | "purchase_order"
        | "offer"
        | "collection"
        | "payment"
        | "pos_sale"
        | "sales_return"
        | "purchase_return"
      partner_type: "customer" | "supplier" | "both"
      stock_movement_type:
        | "manual_in"
        | "manual_out"
        | "adjustment"
        | "purchase_invoice"
        | "sales_invoice"
        | "pos_sale"
        | "return"
        | "reversal"
        | "inventory_count"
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
  public: {
    Enums: {
      account_tx_status: ["active", "cancelled"],
      account_tx_type: [
        "opening",
        "income",
        "expense",
        "transfer_in",
        "transfer_out",
        "collection",
        "payment",
        "reversal",
      ],
      account_type: ["cash", "bank", "credit_card", "other"],
      app_role: ["platform_admin"],
      company_role: ["owner", "admin", "member"],
      document_status: [
        "draft",
        "sent",
        "approved",
        "rejected",
        "cancelled",
        "paid",
        "completed",
        "partially_paid",
      ],
      document_type: [
        "sale_invoice",
        "purchase_invoice",
        "sale_order",
        "purchase_order",
        "offer",
        "collection",
        "payment",
        "pos_sale",
        "sales_return",
        "purchase_return",
      ],
      partner_type: ["customer", "supplier", "both"],
      stock_movement_type: [
        "manual_in",
        "manual_out",
        "adjustment",
        "purchase_invoice",
        "sales_invoice",
        "pos_sale",
        "return",
        "reversal",
        "inventory_count",
      ],
    },
  },
} as const
