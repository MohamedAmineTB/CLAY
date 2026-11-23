import { Anton, Archivo, JetBrains_Mono } from 'next/font/google';

export const anton = Anton({ weight: '400', subsets: ['latin', 'latin-ext'], variable: '--font-anton', display: 'swap' });
export const archivo = Archivo({ subsets: ['latin', 'latin-ext'], variable: '--font-archivo', display: 'swap' });
export const jetbrains = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--font-jbm', display: 'swap' });

export const fontVars = `${anton.variable} ${archivo.variable} ${jetbrains.variable}`;
