import React, { useState, useEffect, useRef } from 'react';

export function useFormLocalStorage<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const readKey = (k: string): T => {
    try {
      const item = window.localStorage.getItem(k);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${k}":`, error);
      return initialValue;
    }
  };

  const [storedValue, setStoredValue] = useState<T>(() => readKey(key));
  const activeKeyRef = useRef<string>(key);

  useEffect(() => {
    if (activeKeyRef.current !== key) {
      // Key switched (e.g., switching tabs): load the target key's state without overwriting it
      activeKeyRef.current = key;
      setStoredValue(readKey(key));
      return;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(storedValue));
    } catch (error) {
      console.warn(`Error setting localStorage key "${key}":`, error);
    }
  }, [key, storedValue]);

  return [storedValue, setStoredValue];
}
