/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        board: '#23362F',
        boardHi: '#34503F',
        chalkText: '#E9EFEA',
        chalkMuted: '#9DB3A7',
        chalk: '#F4F6F3',
        paper: '#FFFFFF',
        text: '#22272B',
        muted: '#5D676E',
        ink: '#1E3A5F',
        inkSoft: '#E6ECF3',
        marigold: '#E3A21A',
        mariSoft: '#FBF1DA',
        red: '#B42318',
        redSoft: '#FCE9E7',
        green: '#1F7A4D',
        greenSoft: '#E5F3EB',
        line: '#D5DBD7',
      },
      fontFamily: {
        sans: ['"Public Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
