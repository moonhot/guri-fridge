// 구리네 냉장고 설정
// firebase: Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에서 복사한 값
//   (이 값은 공개돼도 괜찮은 '연결 주소'예요. 데이터는 firestore.rules로 막혀 있어요)
// adminEmail: 관리자 계정 (다른 계정은 로그인 후 관리자가 앱에서 승인해야 들어올 수 있음)
// firestore.rules의 isAdmin()에도 같은 이메일이 들어 있어야 함
window.GURI_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyAsrTshMmkd03k8B8x0ERbnI8ZwEUbEoUw',
    authDomain: 'guri-fridge.firebaseapp.com',
    projectId: 'guri-fridge',
    storageBucket: 'guri-fridge.firebasestorage.app',
    messagingSenderId: '442730545203',
    appId: '1:442730545203:web:9603b5f99f6cd7901ca346',
  },
  household: 'guri',
  adminEmail: 'ansgkr1208@gmail.com',
};
