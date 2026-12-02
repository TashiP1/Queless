import Constants from 'expo-constants';
import { Platform } from 'react-native';

const metroAddress = Constants.expoConfig?.hostUri;
const host = metroAddress?.match(/^(\[[^\]]+\]|[^:/]+)/)?.[1];
const defaultHost = Platform.OS === 'android' && (!host || host === 'localhost' || host === '127.0.0.1')
  ? '10.0.2.2'
  : host || 'localhost';
const defaultUrl = `http://${defaultHost}:3001/api`;
const API_URL = process.env.EXPO_PUBLIC_API_URL || defaultUrl;
const base = API_URL.replace(/\/$/, '').replace(/\/api$/, '') + '/api';
export class ApiError extends Error { constructor(message:string,public status:number){super(message);} }
export async function request<T>(path:string, options:{method?:string;body?:unknown;token?:string;signal?:AbortSignal} = {}):Promise<T> {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const signal=options.signal;
  if(signal?.aborted)abort();
  else signal?.addEventListener('abort',abort);
  const timer=setTimeout(()=>controller.abort(),8000);
  try {
    const response=await fetch(`${base}${path}`,{method:options.method??'GET',headers:{'Content-Type':'application/json',...(options.token?{Authorization:`Bearer ${options.token}`}:{})},body:options.body===undefined?undefined:JSON.stringify(options.body),signal:controller.signal});
    const data=await response.json();
    if(!response.ok) {
      throw new ApiError(data.error||'Your request could not be completed.',response.status);
    }
    return data;
  } catch(error) {
    if(error instanceof TypeError || (error instanceof Error && error.name==='AbortError')) throw new Error('Cannot connect to QueueLess. Check your connection and try again.');
    throw error;
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export function reference() {return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;}
