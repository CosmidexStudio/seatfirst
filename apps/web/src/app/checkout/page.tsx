import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

export { CheckoutPage as default } from '../../screens/CheckoutPage';
