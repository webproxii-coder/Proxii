export type Website = {
  id: string
  name: string
  url: string
  description: string
  category: string
  logo_url: string | null
  is_approved: boolean
  submitted_by?: string | null
  created_at: string
}

export type WebsiteForm = {
  name: string
  url: string
  description: string
  category: string
  logo_url: string | null
}

export type HubUser = {
  id: string
  username: string
}
