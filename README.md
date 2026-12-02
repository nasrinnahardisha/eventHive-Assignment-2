# EventHive — Event & Ticket Booking Platform API

EventHive is a backend REST API for managing community events and ticket bookings with seat availability tracking, role-based access control, and booking cancellation. Built with Node.js, Express 5, TypeScript (`strict: true`), and PostgreSQL (`pg` Pool) using parameterized raw SQL queries (`$1, $2`).

## Links

- **Live URL:** https://event-hive-assignment-2.vercel.app/
- **GitHub:** https://github.com/nasrinnahardisha/eventHive-Assignment-2
- **Interview Video:** https://drive.google.com/file/d/16GwhuhhAn1i4i4UsZGhbl2hkCmA8Jz6d/view?usp=sharing

## Tech Stack

- Node.js (LTS), TypeScript (`strict: true`)
- Express.js v5
- PostgreSQL with native `pg` (`Pool`) and parameterized raw SQL queries
- JWT (`jsonwebtoken`), `bcrypt`, role-based authorization (`attendee`, `organizer`)
- Custom `AppError` and centralized 4-parameter error-handling middleware

## Environment Variables

Create a `.env` file in the root directory (see `.env.example`):

    PORT=8000
    DATABASE_URL=postgresql://username:password@host:5432/eventhive?sslmode=require
    JWT_SECRET=your_jwt_secret
    JWT_EXPIRES_IN=7d

## Getting Started

1. Clone the repository and install dependencies:

       git clone https://github.com/nasrinnahardisha/eventHive-Assignment-2.git
       cd eventHive-Assignment-2
       npm install

2. Set up your environment variables in `.env`.
3. Create the `users`, `events`, and `bookings` tables in PostgreSQL with their constraints and foreign keys.
4. Run the project:

       npm run dev

   For production build and start:

       npm run build
       npm start

## API Endpoints

Base URL: `/api/v1`

Protected routes accept `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`.

### Authentication

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/signup` | Public | Register a new user (`role` defaults to `attendee`; accepts `attendee` or `organizer`) |
| `POST` | `/api/v1/auth/login` | Public | Log in with email and password to receive JWT token and user details |

### Events

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/events` | Organizer | Create an event (`available_seats` initialized to `total_seats`, `organizer_id` from token) |
| `GET` | `/api/v1/events` | Public | Get all events (newest first) or search via `?search=<text>` (`ILIKE` on `title` or `description`) |
| `GET` | `/api/v1/events/:id` | Public | Get a single event by ID along with `organizer` info |
| `PATCH` | `/api/v1/events/:id` | Event Organizer | Update event fields; recalculates `available_seats = new_total_seats - sold` when `total_seats` changes |
| `DELETE` | `/api/v1/events/:id` | Event Organizer | Delete an event if it has no `confirmed` bookings (cancelled bookings cascade delete) |

### Bookings

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/bookings` | Authenticated (not own event) | Book tickets for an upcoming event with available seats and calculate `total_price` |
| `GET` | `/api/v1/bookings` | Authenticated | Get the logged-in user's bookings (newest first) with nested `event` details |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Booking Owner | Cancel a `confirmed` booking before the event starts and restore `available_seats` |

## Author

Nasrin Nahar  
- GitHub: https://github.com/nasrinnahardisha  
- LinkedIn: https://www.linkedin.com/in/nasrin-nahar-disha/