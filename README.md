# EventHive – Event & Ticket Booking Platform API

EventHive is a scalable, modular backend platform built with **Node.js**, **Express 5**, **TypeScript**, and **PostgreSQL** (`pg` Pool with parameterized raw SQL queries). It enables organizers to create and manage community events with real-time seat inventory tracking, while allowing attendees and organizers to browse events, book tickets safely using database transactions, and manage booking histories.

---

## Live Links & Video Presentation

- **Live Deployment URL:** ``
- **GitHub Repository:** `https://github.com/nasrinnahardisha/eventHive-Assignment-2`
- **Technical Interview Video:** `https://drive.google.com/your-public-video-link`

---

## Technology Stack & Architecture

- **Runtime & Language:** Node.js (LTS), TypeScript (`strict: true`)
- **Framework:** Express.js v5
- **Database:** PostgreSQL using native `pg` (`Pool`) driver with parameterized queries (`$1, $2`) — no ORMs
- **Authentication & Security:** JWT (`jsonwebtoken`), Password Hashing (`bcrypt`), Role-Based Access Control (`attendee`, `organizer`)
- **Validation & Error Handling:** Zod schema validation & centralized 4-parameter error-handling middleware with a custom `AppError` class
- **Architecture:** Feature-based modular & layered structure (`route → controller → service`)

### Folder Structure

```text
├── README.md
├── package.json
├── tsconfig.json
├── .env.example
└── src/
    ├── app.ts
    ├── server.ts
    ├── config/
    │   ├── db.ts
    │   └── env.ts
    ├── middleware/
    │   ├── auth.middleware.ts
    │   ├── validate.middleware.ts
    │   └── error.middleware.ts
    ├── utils/
    │   └── AppError.ts
    └── modules/
        ├── auth/
        ├── event/
        └── booking/
```

---

## Local Setup & Installation

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/nasrinnahardisha/eventHive-Assignment-2.git](https://github.com/nasrinnahardisha/eventHive-Assignment-2.git)
   cd eventHive-Assignment-2
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Create a `.env` file in the root directory based on `.env.example`:
   ```env
   PORT=5000
   DATABASE_URL=postgresql://username:password@localhost:5432/eventhive
   JWT_SECRET=your_super_secret_jwt_key
   JWT_EXPIRES_IN=7d
   ```

4. **Initialize PostgreSQL Tables:**
   Run the SQL schema (`users`, `events`, `bookings`) in your PostgreSQL instance (NeonDB / Supabase / local PostgreSQL).

5. **Run the server:**
   ```bash
   # Development mode
   npm run dev

   # Production build & start
   npm run build
   npm start
   ```

---

## API Endpoints Documentation

Base URL: `/api/v1`

> **Authentication Header:** Protected endpoints require `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`).

### 1. Authentication Module

#### `POST /api/v1/auth/signup` — Register a New User
- **Access:** Public
- **Request Body:**
  ```json
  {
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "password": "securePassword123",
    "role": "organizer"
  }
  ```
  *(Note: `role` is optional and defaults to `"attendee"`. Accepted values: `"attendee"`, `"organizer"`)*
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "User registered successfully",
    "data": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer",
      "created_at": "2026-11-15T09:00:00.000Z",
      "updated_at": "2026-11-15T09:00:00.000Z"
    }
  }
  ```

#### `POST /api/v1/auth/login` — User Login
- **Access:** Public
- **Request Body:**
  ```json
  {
    "email": "sarah@eventhive.com",
    "password": "securePassword123"
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "user": {
        "id": 1,
        "name": "Sarah Connor",
        "email": "sarah@eventhive.com",
        "role": "organizer"
      }
    }
  }
  ```

---

### 2. Events Module

#### `POST /api/v1/events` — Create Event
- **Access:** Protected (`organizer` only)
- **Request Body:**
  ```json
  {
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "price": 1500.00
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Event created successfully",
    "data": {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  }
  ```

#### `GET /api/v1/events` — Get All Events (Optional Search)
- **Access:** Public
- **Query Params:** `?search=<keyword>` (case-insensitive partial match on `title` or `description`)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Events retrieved successfully",
    "data": [
      {
        "id": 1,
        "title": "TypeScript Advanced Architecture",
        "description": "Deep dive into enterprise TS patterns and modular design.",
        "category": "tech",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub",
        "total_seats": 50,
        "available_seats": 50,
        "price": "1500.00",
        "organizer_id": 1,
        "created_at": "2026-11-15T10:30:00.000Z",
        "updated_at": "2026-11-15T10:30:00.000Z"
      }
    ]
  }
  ```

#### `GET /api/v1/events/:id` — Get Single Event by ID
- **Access:** Public
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Event retrieved successfully",
    "data": {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "organizer": {
        "id": 1,
        "name": "Sarah Connor",
        "email": "sarah@eventhive.com"
      },
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  }
  ```

#### `PATCH /api/v1/events/:id` — Update Event
- **Access:** Protected (`organizer` who created the event)
- **Request Body (partial update, at least 1 field):**
  ```json
  {
    "title": "TypeScript Masterclass",
    "total_seats": 60
  }
  ```
- **Response (`200 OK`):** Returns updated event object with recalculated `available_seats`.

#### `DELETE /api/v1/events/:id` — Delete Event
- **Access:** Protected (`organizer` who created the event)
- **Rule:** Blocked (`400 Bad Request`) if confirmed bookings exist; cancelled bookings are cascade deleted.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Event deleted successfully",
    "data": null
  }
  ```

---

### 3. Bookings Module

#### `POST /api/v1/bookings` — Book Event Tickets
- **Access:** Protected (`attendee` or `organizer`, except the event's own organizer)
- **Request Body:**
  ```json
  {
    "event_id": 1,
    "tickets_booked": 2
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Tickets booked successfully",
    "data": {
      "id": 1,
      "event_id": 1,
      "attendee_id": 2,
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z",
      "updated_at": "2026-11-15T11:15:00.000Z"
    }
  }
  ```

#### `GET /api/v1/bookings` — Get User Bookings
- **Access:** Protected (returns authenticated user's bookings, newest first)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Bookings retrieved successfully",
    "data": [
      {
        "id": 1,
        "event": {
          "id": 1,
          "title": "TypeScript Masterclass",
          "date": "2026-12-10T10:00:00.000Z",
          "location": "Dhaka Tech Hub"
        },
        "tickets_booked": 2,
        "total_price": "3000.00",
        "status": "confirmed",
        "created_at": "2026-11-15T11:15:00.000Z"
      }
    ]
  }
  ```

#### `PATCH /api/v1/bookings/:id/cancel` — Cancel Booking
- **Access:** Protected (booking owner only)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Booking cancelled successfully",
    "data": {
      "id": 1,
      "event_id": 1,
      "attendee_id": 2,
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "cancelled",
      "created_at": "2026-11-15T11:15:00.000Z",
      "updated_at": "2026-11-15T12:00:00.000Z"
    }
  }
  ```

---

## Standard Error Response Format

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "tickets_booked",
      "message": "Must be at least 1"
    }
  ]
}
```