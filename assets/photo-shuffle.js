export class PhotoShuffle {
  viewed = new Set();
  lastViewed = null;
  pending = 0;

  pick(photos) {
    if (photos.length === 0) return null;

    let choices = photos.filter(photo => !this.viewed.has(photo));
    if (choices.length === 0) {
      if (this.pending > 0) return null;
      this.viewed.clear();
      choices = photos.length > 1
        ? photos.filter(photo => photo !== this.lastViewed)
        : photos;
    }

    return choices[Math.floor(Math.random() * choices.length)];
  }

  markViewed(photo) {
    this.viewed.add(photo);
    this.lastViewed = photo;
  }
}
