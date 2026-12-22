import './globals.css';

export const metadata = {
  title: 'BioLogic AI - Producción de Cuyes',
  description:
    'Sistema de gestión zootécnica con IA especializado en crianza tecnificada de cuyes.',
  icons: {
    icon: '/logo.jpg',
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('biologic_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved ? saved === 'dark' : prefersDark;
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased text-slate-900 bg-slate-50 dark:bg-slate-900 dark:text-slate-50 transition-colors duration-300">
        {children}
      </body>
    </html>
  );
}