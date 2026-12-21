// Seconds into the uninterrupted Cantonese tour. The cassette plays after each marked note.
export const notes: Record<
  string,
  { at: number; end: number; text: string; quote?: number }
> = {
  sisters: {
    at: 0,
    end: 12.75,
    text: '喂，阿欣，頭先你問邊個係我嫲嫲呀？左手邊嗰個。唔係，張相嘅左手邊呀。其實呢，三個我都叫嫲嫲㗎。',
  },
  tea: {
    at: 12.75,
    end: 27.34,
    text: '嗱，著綠色衫嗰個就係我阿媽。靚呢？隔籬嗰兩個係佢啲姊妹。左邊嗰個係我舅父。佢走咗之後呢，佢哋沖功夫茶，仲係擺四隻杯㗎。',
  },
  parents: {
    at: 27.34,
    end: 41.17,
    text: '呢個細路咪我囉。你知唔知你公公問個影相佬咩呀？佢話，可唔可以影到我靚仔啲呀？人哋話，咁你行開少少，我淨係影你太太同個女。',
  },
  roof: {
    at: 41.17,
    end: 54.48,
    text: '呢度係天台呀。我婆婆淨係識講潮州話嘅。佢要我用潮州話問佢，先至肯剝個柑畀我食。唉，而家……我淨係記得點講再嚟一個。',
  },
  banquet: {
    at: 54.48,
    end: 68.19,
    text: '等陣，等我數吓先。五個仔，兩個女……係喇，齊人喇。中間嗰個係我爺爺。你公公呢，就係舉起隻杯嗰個。嗰餐飯嘈到呀！',
  },
  teens: {
    at: 68.19,
    end: 80.96,
    text: '你舅父細個係咁嘅樣㗎。嗰日我哋搭咗幾多轉船呀？三轉？我等緊收音機播我點嗰首歌。佢話，家姐呀，我冇錢再搭喇。',
  },
  shop: {
    at: 80.96,
    end: 98.9,
    text: '阿欣呀，你睇吓呢張相吖。嗱，著紅衫嗰個係我嚟㗎。你睇吓你公公笑到…… 見唔見到上面嗰個鐘呀？我偷偷哋較快咗七分鐘。我嗰陣真係以為佢唔知㗎。',
  },
  travel: {
    at: 98.9,
    end: 113.33,
    text: '嗰日飛多倫多呀。你公公畀咗盒帶我，我仲以為係歌嚟㗎。兩邊都係學英文嘅。我同阿傑講，錄歌畀我嗰陣，唔好熄咪呀，我想聽吓舖頭把聲。',
  },
  tape: {
    at: 113.33,
    end: 135.97,
    text: '你記唔記得頭先個鐘呀？原來佢一個禮拜慢一分鐘㗎。你公公逢星期日都會較快返嗰一分鐘。你聽吓……呢把就係佢把聲喇。',
    quote: 125.58,
  },
  toronto: {
    at: 135.97,
    end: 152.38,
    text: '呢個廚房，你認唔認得呀？你婆婆喺度煲水，我就擔張凳爬上去，將個鐘較快七分鐘。跟住我寫咗封信返去，話畀你公公知。',
    quote: 147.35,
  },
  ny: {
    at: 152.38,
    end: 164.21,
    text: '嗱，紐約。阿偉同我四叔。叫佢寄個地址畀我，佢就寄張相嚟。結果我要打去卡加利問姑姐，先至知佢住邊。',
  },
  reunion: {
    at: 164.21,
    end: 176.83,
    text: '阿欣，呢個咪你囉！第一次見公公，你叫佢講一句，喂，多倫多呀？跟住你就擰轉頭同我講，媽咪，係佢呀！你認得佢把聲。',
  },
  california: {
    at: 176.83,
    end: 190.74,
    text: '我同兩個姨媽好多年冇聯絡喇。去到加州，我拎返嗰張飲茶嘅相出嚟。嗱，你反轉睇吓，呢四個名係細姨寫㗎。我嗰時先知我舅父叫咩名。',
  },
  return: {
    at: 190.74,
    end: 203.74,
    text: '你舅父由紐約搬咗返香港，我哋走返去間舖頭。兩個喺門口拗，條鎖匙以前收埋喺邊度。點知……個新老闆行出嚟，指畀我哋睇。',
  },
  window: {
    at: 203.74,
    end: 219.49,
    text: '尋日你個仔問我，婆婆，邊個係阿玲呀？我指住張相，再指吓自己。佢話，婆婆，播多次吖，我想聽多次佢叫你個名。',
    quote: 215.09,
  },
}

// Independent of the guided tour. Mei speaks about Mr Lau without a photo.
export const meiNote = {
  text: '阿玲呀，你記唔記得呀？你爸爸成日聽住收音機嚟對錶。舖頭個鐘快咗七分鐘，佢一早就知㗎喇。',
  en: 'Ah Ling, remember how your dad always set his watch by the radio? He knew all along that the shop clock was seven minutes fast.',
}
