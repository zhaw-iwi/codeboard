<br />
<div align="center">
  <img src="https://upload.wikimedia.org/wikipedia/commons/e/e6/ZHAW_Logo.svg" alt="Logo" width="120" height="120">
  <h3 align="center">codeboard</h3>
  codeboard is a web-based IDE to teach programming in the classroom. This is the core of the codeboard web application. 
  <p>Part of the <a href="https://github.com/codeboardio">codeboard.io</a> project.</p>
</div>

<!-- INSTALLATION -->

## Installation

Clone the repository to your server

```
git clone https://github.com/zhaw-iwi/codeboard.git
```

The repository has two parts, each with its own `package.json`:

- `backend/`: Express server (API, LTI, proxy to Mantra)
- `frontend/`: Vue app (Vite, Vuetify)

Install the dependencies of both

```
cd codeboard/backend && npm install
cd ../frontend && npm install
```

### Requirements

codeboard requires NodeJS, MySQL, MongoDB.

- Nodejs: 24 or newer
- MongoDB: tested with version 5.7.0

### Preparing the server

We need to install MySQL and create a database:

```
# Update packages and sources
sudo apt-get update

# Install MySQL and set the the root password
sudo apt-get install mysql-server

# Tell MySQL to create its DB directory structure
sudo mysql_install_db

# Run a security script
sudo mysql_secure_installation

# You should now create a db user with limited privilges and a secure password.
# Then create the database for codeboard using the MySQL command:
# CREATE SCHEMA `codeboard` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
# The backend creates the tables at its first start.
```

We also need to install MongoDB. Follow the instructions [here](https://www.digitalocean.com/community/tutorials/how-to-install-mongodb-on-ubuntu-14-04).

<!-- CONFIGURATION -->

## Configuration

Settings like database credentials, Mantra and OpenAI are read from `backend/.env` (not in git)

```
cd backend
cp .env.example .env
```

Variables that are already set in the environment (e.g. by pm2) take precedence over `.env`.
The defaults are in `backend/lib/config/config.js`.

<!-- RUN AND TEST -->

## Run and Test

Run codeboard in development mode

```
# backend on http://localhost:3000
cd backend && npm start

# frontend on http://localhost:5173 (proxies /api etc. to the backend)
cd frontend && npm run dev
```

Lint the frontend (ESLint and oxlint)

```
cd frontend && npm run lint
```

<!-- DEPLOYMENT -->

## Deployment

The app is built on the server; pm2 runs `backend/server.js`, `backend/.env` contains `NODE_ENV=production`.

```
git pull
cd backend && npm ci
cd ../frontend && npm ci && npm run build
pm2 reload <app>
```

Images uploaded by project owners are stored in `backend/public/images/projects` (not in git).

<!-- IMPLEMENTATION -->

## Implementation

### API Documentation

Explore the API endpoints using the following [Postman collection](https://documenter.getpostman.com/view/18706406/2sA3BkcYVT). This collection includes all the necessary requests to interact with our application effectively.

## License

This project is available under the MIT license. See [LICENSE](https://github.com/codeboardio/mantra/blob/master/LICENSE) for the full license text.

_Important_: This project may use 3rd party software which uses others licenses. If you're planning to use this project, make sure your use-case complies with all 3rd party licenses.
