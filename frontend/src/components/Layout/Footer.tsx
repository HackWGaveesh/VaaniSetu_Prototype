import React from 'react';
import { Link } from 'react-router-dom';

const TELEGRAM_URL = import.meta.env.VITE_TELEGRAM_URL || 'https://web.telegram.org/k/#@VaaniSetu_Bot';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-gray-200 py-4 px-6 text-center text-sm text-gray-500">
      <p>
        © {new Date().getFullYear()} VaaniSetu — Voice Bridge for 900M Indians. AWS AI for Bharat.
      </p>
      <div className="mt-2 flex justify-center gap-4 flex-wrap">
        <Link to="/" className="hover:text-primary-600">Home</Link>
        <Link to="/dashboard" className="hover:text-primary-600">Dashboard</Link>
        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-primary-600 inline-flex items-center gap-1"
        >
          Telegram
        </a>
      </div>
      <p className="mt-3 text-xs text-gray-400 max-w-xl mx-auto">
        SMS and voice call features are implemented but unavailable here due to AWS account/region limitations (e.g. SNS/Connect access). Use the app or Telegram for support.
      </p>
    </footer>
  );
}
