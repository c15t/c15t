import { c15tInstance } from '@c15t/backend';

// A Server Component import makes Turbopack check the client asset graph.
const SelfHostPage = () => <p>{typeof c15tInstance}</p>;

export default SelfHostPage;
