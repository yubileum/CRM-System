module.exports = {
      content: ['./index.html','./*.tsx','./components/**/*.tsx'],theme: {
        extend: {
          fontFamily: {
            sans: ['Inter', 'system-ui', 'sans-serif'],
          },
          colors: {
            brand: {50:'#f6f3ff',100:'#ede6ff',200:'#dcd0ff',300:'#c5aaff',400:'#a17af4',500:'#8454ea',600:'#6d36db',700:'#5726b8',800:'#482392',900:'#321667'},
            coffee: {
              50: '#fcf9f4',
              100: '#f5ebe0',
              200: '#e3d5c6',
              300: '#d1bfa8',
              800: '#4a3b32',
              900: '#2d241e',
              950: '#1a1410',
            }
          }
        }
      }
    };
