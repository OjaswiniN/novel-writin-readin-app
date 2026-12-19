import type { Book } from '../../shared/types/domain';
import type { ImageSourcePropType } from 'react-native';

export const samples: Book[] = [
  // https://images.unsplash.com/photo-1490750967868-88aa4486c946
  { id: 'sample-0', title: 'The Summer We Kept', author: 'Ira Sen', category: 'Romance', tags: ['reunion'], description: 'We buried our wedding rings in the garden at seventeen. When I came back to sell the house, there were three.' },
  // https://images.unsplash.com/photo-1519608487953-e999c86e7455
  { id: 'sample-1', title: 'After Midnight', author: 'Leo Park', category: 'Crime', tags: ['noir'], description: 'At twelve the whole street went dark. In the window opposite, a match flared. Someone was lighting the candles on my birthday cake. I lived alone.' },
  // https://images.unsplash.com/photo-1518837695005-2083093ee35b
  { id: 'sample-2', title: 'Saltwater', author: 'Maya Ellis', category: 'Poetry', tags: ['ocean'], description: 'My father taught me to float by taking his hands away. All these years I have called that summer the year he taught me to stay.' },
  // https://images.unsplash.com/photo-1500530855697-b586d89ba3ee
  { id: 'sample-3', title: 'Exit 09', author: 'Zoya Ali', category: 'Thriller', tags: ['road trip'], description: 'We passed the same hitchhiker three times. The fourth time she was in the back seat, buckling up.' },
  // https://images.unsplash.com/photo-1519125323398-675f0ddb6308
  { id: 'sample-4', title: 'Out Of Office', author: 'Sam Lake', category: 'Comedy', tags: ['work'], description: 'My automatic reply has been doing my job for six weeks. Today it got promoted. I report to it on Monday.' },
  // https://images.unsplash.com/photo-1519681393784-d120267933ba
  { id: 'sample-5', title: 'Where Stars Fall', author: 'Noor Vale', category: 'Mystery', tags: ['mountains'], description: 'Every winter, a letter arrives from the observatory. This year it came in my handwriting. The postmark was tomorrow.' },
];

export const artwork: Record<string, ImageSourcePropType> = {
  'sample-0': require('./assets/story-0.jpg'),
  'sample-1': require('./assets/story-1.jpg'),
  'sample-2': require('./assets/story-2.jpg'),
  'sample-3': require('./assets/story-3.jpg'),
  'sample-4': require('./assets/story-4.jpg'),
  'sample-5': require('./assets/story-5.jpg'),
};
