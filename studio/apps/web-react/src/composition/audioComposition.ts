import { CheckAudioServer, ListAudioLanguages, ListAudioVoices, GenerateSpeech } from '@game-data/application';
import { AudioController, AudioPresenter } from '@game-data/presentation';
import { HttpAudioServerClient } from '../adapters/HttpAudioServerClient';

export function audioComposition() {
  const client = new HttpAudioServerClient();
  const checkServer = new CheckAudioServer(client);
  const listLanguages = new ListAudioLanguages(client);
  const listVoices = new ListAudioVoices(client);
  const generateSpeech = new GenerateSpeech(client);

  const audioPresenter = new AudioPresenter();
  const audioController = new AudioController(checkServer, listLanguages, listVoices, generateSpeech, audioPresenter);

  return { audioController, audioPresenter };
}
