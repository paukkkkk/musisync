import TrackPlayer from 'react-native-track-player';
import 'expo-router/entry';
TrackPlayer.registerPlaybackService(() => require('./src/services/trackPlayerService').default);
