export type DecorItem = { type: string; label: string; x: number; y: number; w: number; h: number };

export type Restaurant = {
  id: string;
  name: string;
  cuisine: string | null;
  description: string | null;
  address: string | null;
  phone: string | null;
  image_url: string | null;
  accent_color: string;
  timezone: string;
  open_time: string;
  close_time: string;
  closed_weekdays: number[];
  slot_minutes: number;
  booking_minutes: number;
  max_days_ahead: number;
  floor_width: number;
  floor_height: number;
  floor_decor: DecorItem[];
};

export type RestaurantTable = {
  id: string;
  restaurant_id: string;
  label: string;
  seats: number;
  min_party: number;
  shape: 'rect' | 'round';
  area: string | null;
  x: number; y: number; w: number; h: number;
};

export type MenuItem = {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  tags: string[];
  is_available: boolean;
  position: number;
};

export type MenuCategory = { id: string; name: string; position: number; items: MenuItem[] };

export type RestaurantDetail = { restaurant: Restaurant; tables: RestaurantTable[]; menu: MenuCategory[] };

export type ReservationStatus = 'pending' | 'confirmed' | 'rebook_proposed' | 'cancelled';

export type Reservation = {
  id: string;
  restaurant_id: string;
  table_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  party_size: number;
  starts_at: string;
  ends_at: string;
  note: string | null;
  status: ReservationStatus;
  cancelled_by: 'guest' | 'restaurant' | null;
  proposed_starts_at: string | null;
  proposed_table_id: string | null;
  restaurant_message: string | null;
  created_at: string;
};

export type MyReservation = Reservation & {
  restaurant: Pick<Restaurant, 'id' | 'name' | 'address' | 'phone' | 'timezone' | 'accent_color'>;
  table: { label: string; seats: number } | null;
  proposed_table: { label: string; seats: number } | null;
};

export type NewReservation = {
  restaurant_id: string;
  table_id: string;
  starts_at: string;
  party_size: number;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  note?: string;
  push_token?: string;
};

export type GuestAction = 'cancel' | 'accept_rebook' | 'decline_rebook';

/** What the restaurant's one-click page shows. */
export type ActionView = {
  reservation: {
    id: string; status: ReservationStatus; cancelled_by: 'guest' | 'restaurant' | null;
    customer_name: string; customer_phone: string; customer_email: string | null;
    party_size: number; note: string | null; starts_at: string; table_label: string;
    proposed_starts_at: string | null; proposed_table_label: string | null; restaurant_message: string | null;
  };
  restaurant: {
    name: string; timezone: string; open_time: string; close_time: string; closed_weekdays: number[];
    slot_minutes: number; booking_minutes: number; max_days_ahead: number;
  };
};
export type RestaurantActionName = 'view' | 'confirm' | 'cancel' | 'rebook';
