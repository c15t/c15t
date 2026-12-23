import { c15tInstance } from '@c15t/backend';

// Script requests don't connect to the database.
const backend = c15tInstance({
	basePath: '/api/self-host',
	database: { dialect: 'postgres', url: 'postgres://localhost/unused' },
});

export const GET = (request: Request) => backend.handler(request);
