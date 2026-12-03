import type { CompleteTranslations } from '../types';

export const translations: CompleteTranslations = {
	common: {
		acceptAll: 'ସବୁ ଗ୍ରହଣ କରନ୍ତୁ',
		acknowledge: 'ଠିକ୍ ଅଛି',
		close: 'ବନ୍ଦ କରନ୍ତୁ',
		customize: 'ନିଜ ଅନୁସାରେ ବାଛନ୍ତୁ',
		dismiss: 'ହଟାନ୍ତୁ',
		rejectAll: 'ସବୁ ପ୍ରତ୍ୟାଖ୍ୟାନ କରନ୍ତୁ',
		save: 'ସେଟିଂସ୍ ସେଭ୍ କରନ୍ତୁ',
		securedBy: 'ସୁରକ୍ଷା ଦେଉଛି',
	},
	consentGate: {
		actionButton: '{category} ସମ୍ମତି ଚାଲୁ କରନ୍ତୁ',
		error: 'ଏହି ବିଷୟବସ୍ତୁ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।',
		loading: 'ବିଷୟବସ୍ତୁ ଲୋଡ୍ ହେଉଛି…',
		policyBlocked:
			'ଆପଣଙ୍କ ଅଞ୍ଚଳର ସମ୍ମତି ନୀତି ଅନୁସାରେ ଏହି ବିଷୟବସ୍ତୁ ଉପଲବ୍ଧ ନାହିଁ।',
		title: 'ଏହି ବିଷୟବସ୍ତୁ ଦେଖିବାକୁ {category} ସମ୍ମତି ଦିଅନ୍ତୁ।',
	},
	consentManagerDialog: {
		description:
			'ଏଠାରେ ଆପଣଙ୍କ ଗୋପନୀୟତା ସେଟିଂସ୍ ବଦଳାନ୍ତୁ। କେଉଁ ପ୍ରକାରର କୁକିଜ୍ ଓ ଟ୍ରାକିଂ ପ୍ରଯୁକ୍ତିକୁ ଅନୁମତି ଦେବେ, ତାହା ଆପଣ ବାଛିପାରିବେ।',
		title: 'ଗୋପନୀୟତା ସେଟିଂସ୍',
		vendors: {
			disabledByCategory: 'ଭେଣ୍ଡର ବାଛିବାକୁ ଏହି ବର୍ଗ ଚାଲୁ କରନ୍ତୁ।',
			privacyPolicy: 'ଗୋପନୀୟତା ନୀତି',
			switchLabel: '{vendor}କୁ ଅନୁମତି ଦିଅନ୍ତୁ',
			title: 'ଭେଣ୍ଡର ({count})',
		},
	},
	consentTypes: {
		experience: {
			description:
				'ଏହି କୁକିଜ୍ ଆମକୁ ଉନ୍ନତ ଉପଭୋକ୍ତା ଅଭିଜ୍ଞତା ଦେବାରେ ଓ ନୂଆ ସୁବିଧା ପରୀକ୍ଷା କରିବାରେ ସାହାଯ୍ୟ କରେ।',
			title: 'ଅଭିଜ୍ଞତା',
		},
		functionality: {
			description:
				'ଏହି କୁକିଜ୍ ୱେବସାଇଟର ଉନ୍ନତ କାର୍ଯ୍ୟକାରିତା ଓ ବ୍ୟକ୍ତିଗତକରଣ ସମ୍ଭବ କରେ।',
			title: 'କାର୍ଯ୍ୟକାରିତା',
		},
		marketing: {
			description:
				'ଏହି କୁକିଜ୍ ପ୍ରାସଙ୍ଗିକ ବିଜ୍ଞାପନ ଦେଖାଇବା ଓ ସେଗୁଡ଼ିକର ପ୍ରଭାବ ମାପିବା ପାଇଁ ବ୍ୟବହୃତ ହୁଏ।',
			title: 'ମାର୍କେଟିଂ',
		},
		measurement: {
			description:
				'ଏହି କୁକିଜ୍ ଆମକୁ ବୁଝିବାରେ ସାହାଯ୍ୟ କରେ ଯେ ଦର୍ଶକମାନେ ୱେବସାଇଟ ସହ କିପରି କାମ କରନ୍ତି, ଯାହାଦ୍ୱାରା ଆମେ ଏହାର କାର୍ଯ୍ୟଦକ୍ଷତା ବଢ଼ାଇପାରୁ।',
			title: 'ବିଶ୍ଳେଷଣ',
		},
		necessary: {
			description:
				'ୱେବସାଇଟ ଠିକ୍ ଭାବେ ଚାଲିବା ପାଇଁ ଏହି କୁକିଜ୍ ଅତ୍ୟାବଶ୍ୟକ ଏବଂ ଏଗୁଡ଼ିକୁ ବନ୍ଦ କରାଯାଇପାରିବ ନାହିଁ।',
			title: 'ଅତ୍ୟାବଶ୍ୟକ',
		},
	},
	cookieBanner: {
		description:
			'ଏହି ସାଇଟ୍ ଆପଣଙ୍କ ବ୍ରାଉଜିଂ ଅଭିଜ୍ଞତା ଉନ୍ନତ କରିବା, ସାଇଟ୍ ଟ୍ରାଫିକ୍ ବିଶ୍ଳେଷଣ କରିବା ଓ ବ୍ୟକ୍ତିଗତ ବିଷୟବସ୍ତୁ ଦେଖାଇବା ପାଇଁ କୁକିଜ୍ ବ୍ୟବହାର କରେ।',
		noticeDescription:
			'ଏହି ସାଇଟ୍ ଚଳାଇବା, ଟ୍ରାଫିକ୍ ମାପିବା ଏବଂ ବିଷୟବସ୍ତୁ ଓ ବିଜ୍ଞାପନକୁ ବ୍ୟକ୍ତିଗତ କରିବା ପାଇଁ ଆମେ କୁକିଜ୍ ଓ ସେହିପରି ପ୍ରଯୁକ୍ତି ବ୍ୟବହାର କରୁ। ଆପଣ ଯେକୌଣସି ସମୟରେ ଏଥିରୁ ବାହାରି ପାରିବେ କିମ୍ବା ଆପଣଙ୍କ ପସନ୍ଦ ବଦଳାଇ ପାରିବେ।',
		noticeTitle: 'ଗୋପନୀୟତା ସୂଚନା',
		title: 'ଆମେ ଆପଣଙ୍କ ଗୋପନୀୟତାକୁ ସମ୍ମାନ କରୁ',
	},
	iab: {
		banner: {
			andMore: 'ଆଉ {count}ଟି...',
			description:
				'ଆମେ ଏବଂ ଆମର {partnerCount} ଜଣ ସହଯୋଗୀ ଏହି ୱେବସାଇଟ ପାଇଁ ଆପଣଙ୍କ ଡିଭାଇସରେ ସୂଚନା ସଞ୍ଚୟ କରୁ ଓ/କିମ୍ବା ପଢ଼ୁ, ଏବଂ ଅନନ୍ୟ ପରିଚାୟକ ଓ ବ୍ରାଉଜିଂ ତଥ୍ୟ ଭଳି ବ୍ୟକ୍ତିଗତ ତଥ୍ୟ ପ୍ରକ୍ରିୟାକରଣ କରୁ, ଯାହାଦ୍ୱାରା:',
			legitimateInterestNotice:
				'କିଛି ସହଯୋଗୀ ଆପଣଙ୍କ ତଥ୍ୟ ପ୍ରକ୍ରିୟାକରଣ ପାଇଁ ବୈଧ ସ୍ୱାର୍ଥ ଦାବି କରନ୍ତି। ଏହି ପ୍ରକ୍ରିୟାକରଣରେ ଆପତ୍ତି କରିବା, ଆପଣଙ୍କ ପସନ୍ଦ ବଦଳାଇବା ଏବଂ ଯେକୌଣସି ସମୟରେ ଆପଣଙ୍କ ସମ୍ମତି ପ୍ରତ୍ୟାହାର କରିବାର ଅଧିକାର ଆପଣଙ୍କର ଅଛି।',
			partnersLink: '{count} ଜଣ ସହଯୋଗୀ',
			scopeGroup: 'ଆପଣଙ୍କ ପସନ୍ଦ ଏହି ଗୋଷ୍ଠୀର ଆମର ସମସ୍ତ ୱେବସାଇଟରେ ଲାଗୁ ହେବ।',
			scopeServiceSpecific:
				'ଆପଣଙ୍କ ସମ୍ମତି କେବଳ ଏହି ୱେବସାଇଟରେ ଲାଗୁ ହେବ ଏବଂ ଅନ୍ୟ ସେବାକୁ ପ୍ରଭାବିତ କରିବ ନାହିଁ।',
			title: 'ଗୋପନୀୟତା ସେଟିଂସ୍',
		},
		common: {
			acceptAll: 'ସବୁ ଗ୍ରହଣ କରନ୍ତୁ',
			clearSelection: 'ସଫା କରନ୍ତୁ',
			customPartner: 'IAB ସହ ପଞ୍ଜୀକୃତ ନଥିବା କଷ୍ଟମ୍ ସହଯୋଗୀ',
			customize: 'ନିଜ ଅନୁସାରେ ବାଛନ୍ତୁ',
			loading: 'ଲୋଡ୍ ହେଉଛି...',
			rejectAll: 'ସବୁ ପ୍ରତ୍ୟାଖ୍ୟାନ କରନ୍ତୁ',
			saveSettings: 'ସେଟିଂସ୍ ସେଭ୍ କରନ୍ତୁ',
			showingSelectedVendor: 'ବଛାଯାଇଥିବା ଭେଣ୍ଡର ଦେଖାଯାଉଛି',
		},
		preferenceCenter: {
			description:
				'ଏଠାରେ ଆପଣଙ୍କ ଗୋପନୀୟତା ସେଟିଂସ୍ ବଦଳାନ୍ତୁ। କେଉଁ ପ୍ରକାରର କୁକିଜ୍ ଓ ଟ୍ରାକିଂ ପ୍ରଯୁକ୍ତିକୁ ଅନୁମତି ଦେବେ, ତାହା ଆପଣ ବାଛିପାରିବେ।',
			features: {
				description:
					'ପ୍ରକ୍ରିୟାକରଣର ଏହି ଉପାୟଗୁଡ଼ିକ କେବଳ ସେହି ଗୋଟିଏ ବା ଅଧିକ ଉଦ୍ଦେଶ୍ୟ ପାଇଁ ବ୍ୟବହାର କରାଯାଇପାରିବ, ଯାହା ପାଇଁ ଏହି ସୂଚନାରେ ଆପଣଙ୍କୁ ବାଛିବାର ସୁଯୋଗ ଦିଆଯାଇଛି।',
				title: 'ବୈଶିଷ୍ଟ୍ୟ',
			},
			footer: {
				consentStorage:
					'ସମ୍ମତି ପସନ୍ଦ "euconsent-v2" ନାମକ ଏକ କୁକିରେ 13 ମାସ ପାଇଁ ସଞ୍ଚିତ ରହେ। ଆପଣ ପସନ୍ଦ ବଦଳାଇଲେ ଏହି ସମୟସୀମା ପୁଣି ନୂଆ ହୋଇପାରେ।',
			},
			purposeItem: {
				examples: 'ଉଦାହରଣ',
				legitimateInterest: 'ବୈଧ ସ୍ୱାର୍ଥ',
				objectButton: 'ଆପତ୍ତି କରନ୍ତୁ',
				objected: 'ଆପତ୍ତି କରାଯାଇଛି',
				partners: '{count} ଜଣ ସହଯୋଗୀ',
				partnersUsingPurpose: 'ଏହି ଉଦ୍ଦେଶ୍ୟ ବ୍ୟବହାର କରୁଥିବା ସହଯୋଗୀ',
				rightToObject:
					'ବୈଧ ସ୍ୱାର୍ଥ ଆଧାରରେ ହେଉଥିବା ପ୍ରକ୍ରିୟାକରଣରେ ଆପତ୍ତି କରିବାର ଅଧିକାର ଆପଣଙ୍କର ଅଛି।',
				vendorsUseLegitimateInterest:
					'{count}ଟି ଭେଣ୍ଡର ବୈଧ ସ୍ୱାର୍ଥ ଦାବି କରନ୍ତି',
				withYourPermission: 'ଆପଣଙ୍କ ଅନୁମତି ସହ',
			},
			specialPurposes: {
				title: 'ଅତ୍ୟାବଶ୍ୟକ କାର୍ଯ୍ୟ (ଆବଶ୍ୟକ)',
				tooltip:
					'ସାଇଟର କାର୍ଯ୍ୟକାରିତା ଓ ସୁରକ୍ଷା ପାଇଁ ଏଗୁଡ଼ିକ ଆବଶ୍ୟକ। IAB TCF ଅନୁସାରେ, ଏହି ବିଶେଷ ଉଦ୍ଦେଶ୍ୟଗୁଡ଼ିକରେ ଆପଣ ଆପତ୍ତି କରିପାରିବେ ନାହିଁ।',
			},
			tabs: {
				purposes: 'ଉଦ୍ଦେଶ୍ୟ',
				vendors: 'ଭେଣ୍ଡର',
			},
			title: 'ଗୋପନୀୟତା ସେଟିଂସ୍',
			vendorList: {
				adTechProvidersHeading: 'Google ବିଜ୍ଞାପନ ପ୍ରଯୁକ୍ତି ପ୍ରଦାନକାରୀ',
				adTechProvidersNotice:
					'Google IAB ଫ୍ରେମୱର୍କ ବାହାରେ ଏହି ବିଜ୍ଞାପନ ପ୍ରଯୁକ୍ତି ପ୍ରଦାନକାରୀଙ୍କ ସହ କାମ କରେ। ଆପଣ ଏକ ପ୍ରଦାନକାରୀଙ୍କୁ ଚାଲୁ କଲେ ଏବଂ ଡିଭାଇସ୍ ସଞ୍ଚୟ ଓ ବ୍ୟକ୍ତିଗତ ବିଜ୍ଞାପନକୁ ମଧ୍ୟ ଅନୁମତି ଦେଲେ ହିଁ ଆପଣଙ୍କ ସମ୍ମତି ସେହି ପ୍ରଦାନକାରୀଙ୍କ ପାଖରେ ପହଞ୍ଚେ।',
				customVendorsHeading: 'କଷ୍ଟମ୍ ସହଯୋଗୀ',
				customVendorsNotice:
					'ଏମାନେ IAB Transparency & Consent Framework (TCF) ସହ ପଞ୍ଜୀକୃତ ନଥିବା କଷ୍ଟମ୍ ସହଯୋଗୀ। ଏମାନେ ଆପଣଙ୍କ ସମ୍ମତି ଆଧାରରେ ତଥ୍ୟ ପ୍ରକ୍ରିୟାକରଣ କରନ୍ତି ଏବଂ ଏମାନଙ୍କ ଗୋପନୀୟତା ନିୟମ IAB-ପଞ୍ଜୀକୃତ ଭେଣ୍ଡରଙ୍କଠାରୁ ଭିନ୍ନ ହୋଇପାରେ।',
				dataCategories: 'ତଥ୍ୟ ବର୍ଗ',
				features: 'ବୈଶିଷ୍ଟ୍ୟ',
				iabVendorsHeading: 'IAB ପଞ୍ଜୀକୃତ ଭେଣ୍ଡର',
				iabVendorsNotice:
					'ଏହି ସହଯୋଗୀମାନେ IAB Transparency & Consent Framework (TCF) ସହ ପଞ୍ଜୀକୃତ, ଯାହା ସମ୍ମତି ପରିଚାଳନା ପାଇଁ ଏକ ଶିଳ୍ପ ମାନକ',
				legitimateInterest: 'ବୈଧ ସ୍ୱାର୍ଥ',
				maxAge: 'ସର୍ବାଧିକ ଅବଧି: {days} ଦିନ',
				maxAgeRefreshes: '(ନୂଆ ହୁଏ)',
				noVendorsFound: '"{searchTerm}" ସହ ମେଳ ଖାଉଥିବା କୌଣସି ଭେଣ୍ଡର ମିଳିଲା ନାହିଁ',
				nonCookieAccess: 'କୁକି ବିନା ଆକ୍ସେସ୍',
				partnerCount: '{count} ଜଣ ସହଯୋଗୀ',
				partnerPlural: 'ସହଯୋଗୀ',
				partnerSingular: 'ସହଯୋଗୀ',
				privacyPolicy: 'ଗୋପନୀୟତା ନୀତି',
				purposes: 'ଉଦ୍ଦେଶ୍ୟ',
				requiredNotice: 'ସାଇଟର କାର୍ଯ୍ୟକାରିତା ପାଇଁ ଆବଶ୍ୟକ, ବନ୍ଦ କରାଯାଇପାରିବ ନାହିଁ',
				retainedDays: 'ରଖାଯାଏ: {days} ଦିନ',
				retention: 'ସଞ୍ଚୟ ଅବଧି: {days} ଦିନ',
				search: 'ଭେଣ୍ଡର ଖୋଜନ୍ତୁ...',
				showingCount: '{total}ଟି ମଧ୍ୟରୁ {filtered}ଟି ଭେଣ୍ଡର',
				specialFeatures: 'ବିଶେଷ ବୈଶିଷ୍ଟ୍ୟ',
				specialPurposes: 'ବିଶେଷ ଉଦ୍ଦେଶ୍ୟ',
				storageDisclosure: 'ସଞ୍ଚୟ ସମ୍ବନ୍ଧୀୟ ସୂଚନା',
				usesCookies: 'କୁକିଜ୍ ବ୍ୟବହାର କରେ',
			},
		},
	},
	legalLinks: {
		cookiePolicy: 'କୁକି ନୀତି',
		privacyPolicy: 'ଗୋପନୀୟତା ନୀତି',
		termsOfService: 'ସେବା ସର୍ତ୍ତାବଳୀ',
	},
	rights: {
		optOut: 'ମୋ ତଥ୍ୟ ବିକ୍ରି କିମ୍ବା ସେୟାର କରନ୍ତୁ ନାହିଁ',
		preferences: 'ପସନ୍ଦ ପରିଚାଳନା କରନ୍ତୁ',
	},
};

export default translations;
